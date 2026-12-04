# Differential IK from singularity math to constrained QP

Unconstrained differential IK here is the Jacobian transpose, the Moore-Penrose pseudoinverse, damped least squares (DLS), and selectively damped least squares (SDLS). Samuel R. Buss's [IK survey](https://www.cs.cmu.edu/~15464-s13/lectures/lecture6/iksurvey.pdf) is the source for the transpose, the pseudoinverse, and DLS. SDLS is [Buss and Kim, Journal of Graphics Tools, 2005](https://doi.org/10.1080/2151237X.2005.10129202): a separate clamp on each singular vector, not the scalar-lambda DLS formula. Step through the unconstrained gains in [jhavl/dkt](https://github.com/jhavl/dkt). That work excludes joint limits and self-collision.

Joint limits and self-collision below are a modern control extension, not a Buss design rule. Inequality-constrained kinematic QP follows [Kanoun, Lamiraux, and Wieber, IEEE TRO 2011](https://doi.org/10.1109/TRO.2011.2142450). Collision inequalities written as control barrier functions follow [Ames, Xu, Grizzle, and Tabuada, IEEE TAC 2017](https://doi.org/10.1109/TAC.2016.2638961). `motion-stack-and-ik` uses the Buss ladder for the gain and this extension once a limit or a collision bound is a constraint.

## Step 1: FK, SE(3) pose error, and `ClampMag`

Forward kinematics maps joint angles `q in R^n` to an end-effector pose `x = f(q) = (p, R)`. Because `f(q)` is nonlinear, we define a 6D pose error and push it toward zero step by step:

```text
e = [ p* - p              ]   in R^6
    [ log(R* R^T)^vee     ]
```

Always compute orientation error with the SO(3) logarithm (axis-angle vector of the relative rotation `R* R^T`), never by subtracting Euler angles, which introduce gimbal singularities and axis coupling.

Numerical IK runs in two modes:

- **Iterative to convergence (offline L3):** Loop from a seed `q_seed` until `||e|| < tol`, failing if iterations run out. Good for computing a goal `q_goal` or converting a recorded TCP path.
- **One step per control tick (online L3):** Compute one bounded velocity `qd` (or step `dq`) every millisecond so the arm tracks a live target smoothly.

**Clamp large errors first (`ClampMag`).** If a target jumps 30 cm away (or sits outside the reachable workspace), trying to close the full error in one tick pulls the arm straight into a boundary singularity. Cap the translational and rotational error norms before they enter the solver:

```text
e_p <- e_p * min(1, D_max_pos / ||e_p||)
e_o <- e_o * min(1, D_max_rot / ||e_o||)
```

With `ClampMag` in place, you can run smaller damping `lambda` in normal workspace and keep tracking responsive without blowing up on far targets.

## Step 2: linearize with the Jacobian `J`

Take the first-order expansion of FK around the current configuration `q`:

```text
dx ~ J(q) dq,    xdot = J(q) qd,    J in R^{6 x n}
```

Column `j` of the geometric Jacobian is the end-effector linear and angular velocity produced by unit velocity on joint `j` alone. For a revolute joint with unit axis `z_j` passing through point `p_j` and end-effector at `p`:

```text
J_j = [ z_j x (p - p_j) ]     (prismatic joint: [ z_j ; 0 ])
      [       z_j       ]
```

**Frame alignment rule:** `e` and `J` must be expressed in the exact same reference frame. In Pinocchio, `LOCAL`, `WORLD`, and `LOCAL_WORLD_ALIGNED` are three distinct conventions. Multiplying a world-frame `p* - p` by a `LOCAL` Jacobian makes the arm spin the wrong way as soon as the wrist rotates. Before trusting any IK code, check `J` against finite differences `(f(q + eps * delta_j) - f(q)) / eps ~ J_j`.

## Step 3: Why naive `J^{-1}` breaks and what SVD reveals

Trying to solve `J dq = e` runs into these cases:

- **6x6 full rank (6-DoF away from singularities):** Unique inverse `dq = J^{-1} e`.
- **6x7 full row rank (7-DoF redundant):** Infinitely many solutions (a 1D self-motion nullspace). The right pseudoinverse `J^+ = J^T (J J^T)^{-1}` gives the minimum-norm joint step, and `(I - J^+ J) phi` adds any nullspace bias.
- **Rank-deficient Jacobian:** One or more singular values are zero, so those end-effector directions cannot be produced and `J J^T` is singular. An exact `J dq = e` still exists when `e` lies in the column space of `J`; the SVD Moore-Penrose pseudoinverse then returns a minimum-norm solution. If `e` has a component outside that column space, no exact step exists, and the pseudoinverse returns the least-squares step.
- **Unreachable global target:** A pose outside the workspace of `f(q)` does not by itself make `J` at the current `q` rank-deficient. The arm can sit at a full-rank configuration whose local step still cannot reach a distant target. Rank and global reachability are separate facts (Buss, survey section 3).

Now take the Singular Value Decomposition `J = U Sigma V^T = sum_i sigma_i u_i v_i^T` with `sigma_1 >= ... >= sigma_m >= 0`. Each `u_i` is an orthogonal end-effector motion direction, `v_i` is the matching joint-space direction, and `sigma_i` is the velocity gain from joint motion along `v_i` to TCP motion along `u_i`.

Plug SVD into the pseudoinverse:

```text
J^+     = sum_{sigma_i > 0} (1 / sigma_i) v_i u_i^T
J^+ e   = sum_{sigma_i > 0} ( (u_i^T e) / sigma_i ) v_i
dq      = J^+ e + (I - J^+ J) phi
```

`J^+ e` is only the primary task. The nullspace term `(I - J^+ J) phi` is part of the pseudoinverse method on a redundant arm (`phi = 0` recovers the minimum-norm step). It does not appear inside the `1/sigma_i` sum, and it does not bound that sum. The primary-task sum is what produces violent joint snaps:

- When the arm stretches out (workspace boundary singularity) or two wrist axes align (internal singularity, such as joints 4 and 6 collinear), `sigma_min -> 0`.
- Any tiny component of `e` along `u_min` (even 1 mm of sensor or teleop noise) gets multiplied by `1 / sigma_min` and demands tens of rad/s of joint speed.
- In floating-point arithmetic, `sigma_min` almost never equals exact zero; it sits at `1e-4`, where `1 / sigma_min` is `10,000`.

This is also why hard-tolerance offline IK solvers (which demand `||e|| < 1e-5` or fail/restart) hurt live teleop: when a human drags a target slightly past the boundary, a hard solver either freezes with an error or triggers a random restart that flips the arm into another branch. Online tracking needs a continuous, bounded step every cycle, even if it accepts a few millimeters of temporary error.

## Step 4: The solver ladder (Jacobian transpose -> QP)

The primary task of Jacobian transpose, the Moore-Penrose pseudoinverse, and scalar-lambda DLS has the form `dq_task = sum_i tau_i (u_i^T e) v_i`. Only `tau_i` changes. The pseudoinverse method is that sum plus the nullspace term, `dq = J^+ e + (I - J^+ J) phi`. Scalar-lambda DLS, including adaptive lambda, is `dq = J^T (J J^T + lambda^2 I)^{-1} e` with `tau_i = sigma_i / (sigma_i^2 + lambda^2)`. That formula is ordinary or adaptive DLS. It is not SDLS. SDLS clamps each singular component's joint step on its own (Buss and Kim, 2005).

| Method | Formulation | Gain `tau_i` on the primary task | Behavior as `sigma_min -> 0` | Constraints and redundancy | When to use |
|---|---|---|---|---|---|
| Jacobian transpose | `dq = alpha J^T e` | `alpha * sigma_i` | Stable (`tau_i -> 0`), never explodes; slow and zig-zags when ill-conditioned | None | Simple single-effector prototype with loose tracking |
| Pseudoinverse + nullspace | `dq = J^+ e + (I - J^+ J) phi` | `1 / sigma_i` on `J^+ e` only. The nullspace term is extra and is not a `tau_i` | The primary task still explodes. `phi` does not cancel `1/sigma_i` | Nullspace `phi` biases 7-DoF posture or manipulability | Redundant arms kept strictly away from singularities |
| DLS / adaptive DLS | `dq = J^T (J J^T + lambda^2 I)^{-1} e` | `sigma_i / (sigma_i^2 + lambda^2)` | Strictly bounded, peaking at `1 / (2 * lambda)` when `sigma_i = lambda` | One scalar `lambda` (adaptive DLS varies it with `sigma_min`). Limits need a later clamp or the QP below | Default baseline for continuous online tracking away from hard limits |
| SDLS | Per-singular-vector clamp in Buss and Kim 2005, not the scalar-lambda row | Not `sigma_i / (sigma_i^2 + lambda^2)` | A bad singular direction is limited without one global `lambda` dulling healthy axes | Still unconstrained: no joint-limit or collision inequalities | When one singular axis is hard and the others should stay stiff |
| Weighted constrained QP | `min 0.5 sum_k ||W_k (J_k qd - xdot_k)||^2 + 0.5 lambda^2 ||qd||^2` | Bounded by `lambda^2 I` in the Hessian | Same singularity protection as scalar-lambda DLS when `lambda > 0` | Hard joint and velocity bounds, coupling, and CBF collision inequalities (extension past Buss) | Closed-loop hardware control once limits or collision bounds are constraints |

### Understanding each rung on the ladder

1. **Jacobian transpose:** `J^T e` is the negative gradient of `0.5 ||e||^2` (physically, the joint torques from a virtual spring pulling the TCP toward the target). Choosing `alpha = <e, J J^T e> / ||J J^T e||^2` gives a clean step size with no matrix inversion, at the cost of slow convergence along ill-conditioned axes.
2. **Pseudoinverse + nullspace:** `(I - J^+ J)` projects any secondary velocity `phi` into motions that leave the TCP still (elbow swivel on a 7-DoF arm). Common choices are posture centering `phi = -k_p (q - q_rest)` so long teleop sessions do not wind up the arm, or ascending manipulability `w(q) = sqrt(det(J J^T))`. Nullspace helps steer away from singularities, though the primary `1 / sigma_i` term still blows up if the arm enters one.
3. **DLS and adaptive DLS:** Damped least squares trades a bit of tracking error for bounded speed by minimizing `||J dq - e||^2 + lambda^2 ||dq||^2`. The gain bullets and the routine below are this scalar-lambda method plus a nullspace term. SDLS (Buss and Kim, 2005) is a different per-singular-vector clamp. Do not implement SDLS as `J^T (J J^T + lambda^2 I)^{-1}`.
   - When `sigma_i >> lambda`, `sigma_i / (sigma_i^2 + lambda^2) ~ 1 / sigma_i` (accurate tracking).
   - When `sigma_i -> 0`, the gain falls smoothly to `0`, peaking at `1 / (2 * lambda)`.
   - **Adaptive DLS** keeps a small floor `lambda_min > 0` (or ramps up from `lambda_min` toward `lambda_max` when `sigma_min < eps`): `lambda^2 = lambda_min^2 + (1 - (sigma_min / eps)^2) * (lambda_max^2 - lambda_min^2)` for `sigma_min < eps`. Keeping `lambda_min > 0` on hardware prevents sudden spikes between thresholds.
   - **SDLS (Buss and Kim, 2005)** bounds each singular component's joint step on its own, so a bad wrist axis does not dull healthy translation axes. Take the formula from that paper. It is still unconstrained: joint limits and collision stay in the QP extension.
   - **Unit weighting:** Meters and radians live on different scales. Weight the task with `W = diag(w_p I_3, w_o I_3)` (often weighting orientation slightly lower during teleop so a tight wrist target does not whip the whole arm).

```cpp
Vec6 clamp_mag(Vec6 e, double d_max_pos, double d_max_rot) {
  double np = e.head<3>().norm(), no = e.tail<3>().norm();
  if (np > d_max_pos) e.head<3>() *= d_max_pos / np;
  if (no > d_max_rot) e.tail<3>() *= d_max_rot / no;
  return e;
}

Vec7 dls_step(const Mat67& J, const Vec6& e_raw, const Vec7& q,
              const Vec7& q_rest, const Vec6& w) {
  Vec6  e  = clamp_mag(e_raw, D_MAX_POS, D_MAX_ROT);
  Mat67 Jw = w.asDiagonal() * J;
  Vec6  ew = w.asDiagonal() * e;
  Eigen::JacobiSVD<Mat67> svd(Jw, Eigen::ComputeFullU | Eigen::ComputeFullV);
  const auto& S = svd.singularValues();
  double smin = S(5);
  double lam2 = LAM_MIN * LAM_MIN;
  if (smin < EPS) {
    double r = smin / EPS;
    lam2 += (1.0 - r * r) * (LAM_MAX * LAM_MAX - LAM_MIN * LAM_MIN);
  }
  Mat76 Jdls = Mat76::Zero();
  for (int i = 0; i < 6; ++i)
    Jdls += (S(i) / (S(i) * S(i) + lam2))
            * svd.matrixV().col(i) * svd.matrixU().col(i).transpose();
  Vec7 phi = -KP_NULL * (q - q_rest);
  Vec7 dq  = Jdls * ew + (Mat77::Identity() - Jdls * Jw) * phi;
  return clamp_max_abs(dq, DQ_MAX);
}
```

4. **Weighted constrained QP differential IK:** Post-clamping a DLS output distorts the TCP motion direction because the remaining joints do not know one joint hit its stop. Putting the exact same DLS objective inside a quadratic program lets the solver redistribute velocity across the other joints while respecting hard bounds:

```text
min_{qd}   0.5 * sum_k || W_k (J_k qd - xdot_k) ||^2 + 0.5 * lambda^2 ||qd||^2
s.t.       qd_lo <= qd <= qd_hi
           A_c qd + s >= b_c,   s >= 0   (with large penalty on slack s)
```

Three mathematical facts keep a hardware QP healthy:

- **QP does not remove singularities.** With no active constraints, the Hessian is `H = J^T W^T W J + lambda^2 I`, identical to the DLS normal equations. Setting `lambda = 0` leaves `H` rank-deficient at singularities and produces solver errors or speed spikes.
- **One hard velocity box cannot both enforce acceleration and keep `qd = 0` feasible.** While `q` is inside `[q_min, q_max]`, position limits become `(q_min - q) / dt <= qd <= (q_max - q) / dt`, then intersect symmetric velocity limits `[-v_max, v_max]`. If `q` is already outside those bounds, that interval excludes `0`. A raw acceleration interval `[qd_prev - a_max * dt, qd_prev + a_max * dt]` also excludes `0` whenever `|qd_prev| > a_max * dt`. Widening it to `[min(qd_prev - a_max * dt, 0), max(qd_prev + a_max * dt, 0)]` puts `0` back in the box and drops the acceleration limit: with `qd_prev = 1` rad/s, `dt = 0.001` s, and `a_max = 1` rad/s², the widened box admits `qd = 0`, which is an instantaneous `-1000` rad/s². Enforce acceleration with a soft quadratic penalty on `qd - qd_prev`. When the arm must stop faster than `a_max` allows, or `q` is already outside position bounds, use an explicit bounded-stop or hold/recovery policy.
- **Slack on a collision inequality is not a hard clearance guarantee.** Write obstacle and self-collision avoidance as a velocity damper / CBF `n^T J_p qd + s >= -xi * (d - d_s) / (d_i - d_s)` with `s >= 0` and a heavy penalty on `s`, so sensor noise does not by itself make the QP infeasible. If the optimum needs `s > 0`, clearance has already failed or is about to fail. Hold or recover, and log the slack. If the solver returns a non-optimal status, log the status and use that same hold/recovery. Send `qd = 0` only when zero velocity is still a safe command under the active policy.

### Four QP failure modes and their fixes

| Failure mode | Mechanism | Fix |
|---|---|---|
| Tracking lag | Over-damped `lambda`, tight velocity cap, low `K_p`, or missing feedforward | Use adaptive damping, match `K_p` to loop rate, add feedforward `xdot* = K_p e + xdot_ff` |
| Local deadlock | Target lies behind an obstacle; task pull and CBF repulsion cancel (`||e||` large, `||qd|| ~ 0`) | Detect stall over N cycles and hand off to a Layer 4 global planner |
| Constraint chatter | A bound flips active/inactive every tick | Add acceleration smoothing on `qd - qd_prev`, keep a margin before hard stops, warm-start from `qd_prev` |
| Solver infeasible or slack-active | `q` already past a position bound, an acceleration interval that excludes `0`, or dampers that close only with `s > 0` | Soft-penalize acceleration. On out-of-bounds `q` or positive collision slack, hold or recover and log the status. A widened hard box is not both an acceleration limit and a feasible stop |

### Dual-arm extension: one coupled 14-DoF QP

When two 7-DoF arms share workspace, running two independent 7-DoF QPs turns each arm into an unpredictable moving obstacle for the other, causing deadlocks or oscillation. Combine them into a single 14-DoF decision vector `[qd_L; qd_R]` with block-diagonal task Jacobians and one shared collision inequality `d_dot = n^T (J_L qd_L - J_R qd_R) >= -xi * (d - d_s) / (d_i - d_s)`. The QP decides which arm yields and can hold a relative two-hand pose constraint. Time that solve on the station CPU before you assign it a cycle budget.

## Real-time loop hygiene and offline recipes

Here is how the math fits into a 0.5-1 kHz real-time differential IK loop:

```mermaid
flowchart LR
  IN["Teleop / VLA target<br/>30-90 Hz, noisy"] --> F["One-Euro filter<br/>+ jump guard"]
  F --> TG["Target pose x*<br/>upsampled"]
  TG --> QP["Damped QP (L3)<br/>ClampMag + lambda^2 I<br/>+ limits + CBF"]
  FK["FK + Jacobian (L1)<br/>preallocated"] --> QP
  QP --> INT["Integrate on command<br/>q_cmd = q_cmd_prev + qd*dt"]
  INT --> GUARD["Ruckig guard (L5)<br/>v/a/j limits"]
  GUARD --> ROB["Robot drive (L6)<br/>0.5-1 kHz"]
  ROB -- "q_meas" --> FK
```

Key engineering invariants that separate a smooth bench controller from a jittery one:

- **Integrate onto `q_cmd_prev`, never onto noisy `q_meas`.** Feeding encoder noise back into the integrator creates stationary buzzing and slow drift. Reset `q_cmd_prev = q_meas` only on controller activation, fault recovery, or mode switch.
- **Zero heap allocation inside the loop.** Preallocate Pinocchio `Data`, fixed-size Eigen matrices, QP workspaces, filters, and Ruckig buffers at startup; push logs through a lock-free ring buffer to a background thread.
- **Input and output guards at both ends.** Use a One-Euro filter (low `min_cutoff` while still, higher `beta` during fast motion) plus a jump-rejection threshold on incoming poses, and a Ruckig jerk-limited guard on outgoing joint commands.
- **Seed offline IK and chain TCP replay.** For offline PTP, seed from measured `q_now` (plus small neighborhood perturbations), apply `wrap_near(q, q_now)` only on joints that can turn by `2*pi` within limits, and pick minimum weighted joint distance `||q - q_now||_W`. A recorded `q_rec(0)` is a branch hint, not the execution start. For Cartesian LIN or recorded TCP replay, plan a PTP from `q_now` to the accepted `q_0`, solve waypoint `k` seeded from `q_{k-1}` with a `jump_threshold` guard, and replan or refuse if `sigma_min` is below the profile minimum. Damping is not a pass under that threshold. Drop raw recording timestamps. TOPP-RA covers velocity, acceleration, or torque. Jerk bounds need a jerk-capable stage such as Ruckig, then a check of the trajectory you will send.
