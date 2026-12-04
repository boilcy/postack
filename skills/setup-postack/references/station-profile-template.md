# Station profile template

Copy only the YAML block to `.postack/station.yaml` in the robot repo. Then fill it in for one station.

- `null` means unknown. It never means zero, unlimited, or allowed. When a playbook needs a null value, stop and ask.
- Every number has a `source`. For a vendor value, give the document, revision, and page. For a measured value, give the evidence file and date.
- Never copy a number from a pitfall sheet, another station, a simulator, or memory.
- Repeat a list entry for each device. Delete an entry only when the station does not have that device.
- Use `T_<target>_from_<source>` for transforms, and state the quaternion order.
- Keep limits and measurements apart. A field ending in `_max` or `_min`, and every field under `tolerances`, is an acceptance limit: a measured value must pass it. A field under `measured`, plus `held_out_error`, `clock_offset`, and `capture_to_receive_delay`, is an observed result. A measurement never fills a limit field.
- A measured field has `status`: `provisional` (written as `PROVISIONAL until L3` for sensor and camera timing, or `PROVISIONAL until L3c` for actuation and controller timing) or `measured` (from this station, with its evidence file).
- `applies_when` says when a field is required. When it does not apply, write `not_applicable: <reason>` in place of the value. Never leave it out silently.
- This file can name real network addresses. Keep it in a private repo, and put no passwords in it.

```yaml
schema_version: 1

station:
  id: null
  profile_revision: null
  robot_os: null              # OS name and version on the robot PC
  robot_arch: null            # CPU type, such as the output of uname -m
  run_user_group: null        # group that can open the device files
  tmux_session: null

network:
  endpoints: []               # each: {device_id, host, nic}
  subnets: []                 # robot subnets allowed on this PC
  can_interfaces: []          # each: {name, kind, bitrate: {value, unit, source}}
                              # USB-CAN also: usb_alias (stable /dev/serial/by-id/... path), usb_alias_source

devices:
  nodes: []                   # each: {device_id, path, source}; path is a stable /dev name such as /dev/serial/by-id/...
  udev_rules:
    package: null             # system package that installs the rules (never a wheel)
    path: null                # installed rules file, such as /etc/udev/rules.d/...
    source: null

ros:
  distro: null
  domain_id: null             # DDS domain (ROS_DOMAIN_ID)
  rmw_implementation: null
  relays: []                  # each: {from_domain, to_domain, topics}

processes:
  launch_order: []            # every node, cameras and perception included
  exclusive_daemons: []       # vendor programs that must not be running
  control_thread:
    priority: {value: null, source: null}
    cores: {value: null, source: null}

arms:
  - id: null
    vendor: null
    model: null
    serial: null
    firmware: null
    vendor_document: {title: null, revision: null, file: null}
    urdf: {file: null, sha256: null}
    brakeless: null           # true: never disable while raised
    brake_source: null
    command_mode: null        # position or torque
    gravity_compensation: null
    joints:
      - name: null
        sdk_name: null
        sign: null
        offset: {value: null, unit: rad, source: null}
        firmware_hard: {low: null, high: null, unit: rad, source: null}
        firmware_soft: {low: null, high: null, unit: rad, source: null}
        verified_site: {low: null, high: null, unit: rad, source: null}
        speed_max: {value: null, unit: rad/s, source: null}
        acceleration_max: {value: null, unit: rad/s^2, source: null}
        jerk_max: {value: null, unit: rad/s^3, source: null}
        effort_max: {value: null, unit: N*m, source: null}
        margin: {value: null, unit: rad, source: null}
        post_stop_displacement_max: {value: null, unit: rad, source: null}  # stop audit limit for this axis
    low_speed: {value: null, unit: rad/s, source: null}     # L5 and recovery
    smallest_jog: {value: null, unit: rad, source: null}
    home_pose: {joint_order: [], value: null, unit: rad, source: null}
    park_pose: {joint_order: [], value: null, unit: rad, source: null}

hands:
  - id: null
    vendor: null
    model: null
    serial: null
    firmware: null
    vendor_document: {title: null, revision: null, file: null}
    mounted_on: null          # arm id
    mount:                    # pose of the hand on the arm flange
      name: null              # T_<target>_from_<source>
      translation: {value: null, unit: m}
      quaternion: {value: null, order: null}
      source: null
    command_unit: null
    polarity: {open: null, close: null, source: null}  # confirmed on the bus
    brakeless: null
    brake_source: null
    joints: []                # same fields as an arm joint; use its real unit
    grasp_gap:                # applies_when: the hand or gripper confirms a grasp by its gap
      min: {value: null, unit: mm, source: null}
      max: {value: null, unit: mm, source: null}
    contact_tolerance: {value: null, unit: rad, source: null}  # applies_when: tendon hand; per-joint error allowed under contact
    home_pose: {joint_order: [], value: null, unit: null, source: null}
    park_pose: {joint_order: [], value: null, unit: null, source: null}

cameras:
  - id: null
    vendor: null
    model: null
    serial: null              # must match the launch and calibration file
    mounted_on: null
    intrinsics: {file: null, sha256: null}
    extrinsics:
      name: null              # T_<target>_from_<source>
      file: null
      sha256: null            # digest of the calibration file
      urdf_sha256: null       # URDF used for calibration
      held_out_error: {value: null, unit: mm, source: null}   # measured result; the limit is tolerances.frames.held_out_error_max
    clock_offset: {value: null, unit: ms, source: null}
    capture_to_receive_delay: {value: null, unit: ms, source: null}
    max_age: {value: null, unit: ms, source: null}

sensors:
  - id: null
    kind: null
    vendor: null
    model: null
    serial: null
    frame: null
    unit: null
    rate: {value: null, unit: Hz, source: null}
    force:                    # applies_when: kind is force or tactile and a playbook checks contact or grasp force
      deadband: {value: null, unit: N, source: null}
      filter_settle_time_max: {value: null, unit: s, source: null}   # no rise check before this
      rise_min: {value: null, unit: N, source: null}                 # rise from the start load that counts as contact
      rise_window_max: {value: null, unit: s, source: null}

other_actuators: []           # lifts, bases: same fields as an arm, real units

workspace:
  bounds:                     # poses outside are rejected; L3c motion stays inside
    frame: null               # T_<target>_from_<source> name of the frame the bounds use
    x: {low: null, high: null, unit: m, source: null}
    y: {low: null, high: null, unit: m, source: null}
    z: {low: null, high: null, unit: m, source: null}

tolerances:                   # acceptance limits only
  fk_position: {value: null, unit: mm, source: null}
  fk_rotation: {value: null, unit: deg, source: null}
  spatial_miss: {value: null, unit: mm, source: null}
  clearance: {value: null, unit: m, source: null}
  waypoint_jump: {value: null, unit: rad, source: null}
  tracking_error: {value: null, unit: rad, source: null}
  camera_pair_skew: {value: null, unit: ms, source: null}
  frames:
    jacobian_residual_max:
      position: {value: null, unit: m/rad, source: null}
      rotation: {value: null, unit: rad/rad, source: null}
    gravity_error_max: {value: null, unit: deg, source: null}
    transform_identity_error_max:
      translation: {value: null, unit: mm, source: null}
      rotation: {value: null, unit: deg, source: null}
    overlay_error_max:
      pixel: {value: null, unit: px, source: null}
      depth: {value: null, unit: mm, source: null}   # applies_when: the overlay camera has depth
    held_out_error_max: {value: null, unit: mm, source: null}
  motion:
    ptp_start_tolerance: {value: null, unit: rad, source: null}
    singular_value_min: {value: null, unit: null, source: null}   # same unit as the solver Jacobian
    damping: {min: null, max: null, unit: null, source: null}     # min is above zero
    ik_residual_max:
      position: {value: null, unit: mm, source: null}
      rotation: {value: null, unit: deg, source: null}
    cartesian_speed_max: {value: null, unit: m/s, source: null}   # applies_when: the task or vendor sets a Cartesian limit
    layout_search:            # applies_when: motion-gate searches task layouts
      base_x: {low: null, high: null, unit: m, source: null}
      base_y: {low: null, high: null, unit: m, source: null}
      height: {low: null, high: null, unit: m, source: null}
      approach_angle: {low: null, high: null, unit: deg, source: null}
      candidates_max: {value: null, unit: count, source: null}
  teleop:                     # applies_when: the station runs teleop-retarget
    liveness_timeout: {value: null, unit: ms, source: null}
    repeated_payload_count_max: {value: null, unit: count, source: null}
    publish_rate_min: {value: null, unit: Hz, source: null}
    nonfinite_count_max: {value: null, unit: count, source: null}
    retargeter_latency_max:
      p99: {value: null, unit: ms, source: null}
      max: {value: null, unit: ms, source: null}
    retargeter_jitter_max: {value: null, unit: ms, source: null}
    direction_probe:          # teleop-retarget Verify 1 and 2; source: probe test run or operator spec
      alignment_error_max: {value: null, unit: deg, source: null}     # angle between each arm's torso-frame motion and the commanded probe axis
      displacement_min:       # smallest on-axis motion with the commanded sign that counts as a valid probe
        translation: {value: null, unit: m, source: null}             # +x probe
        rotation: {value: null, unit: rad, source: null}              # +z yaw probe
      cross_axis_leakage_max: {value: null, unit: ratio, source: null} # off-axis motion over on-axis motion, same unit
  stop_audit:                 # per-axis displacement limits are arms[].joints[].post_stop_displacement_max
    settle_time_max: {value: null, unit: s, source: null}         # stop command to motion inside the bound
    timestamp_skew_max: {value: null, unit: ms, source: null}     # record clock against command clock

timing:                       # acceptance limits and set rates
  control_rate: {value: null, unit: Hz, source: null}
  control_loop_jitter_max: {value: null, unit: ms, source: null}   # p99/max loop dt overshoot, distinct from cycle_budget
  reference_interval_min: {value: null, unit: s, source: null}
  reference_interval_max: {value: null, unit: s, source: null}
  cycle_budget: {value: null, unit: s, source: null}               # set from measured.cycle_time_cold
  observation_to_command_deadline: {value: null, unit: s, source: null}

measured:                     # observed results from this station, never limits
  cycle_time_cold: {p50: null, p99: null, max: null, unit: s, status: null, source: null}
  cycle_time_warm: {p50: null, p99: null, max: null, unit: s, status: null, source: null}
  camera_pair_skew: {value: null, unit: ms, status: null, source: null}

operator:
  estop_checked: null         # date and evidence file
  recovery_rehearsal: null    # evidence file
```
