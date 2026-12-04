---
name: principle-no-invented-hardware-specs
description: Apply when a limit, unit, geometry, inertia, mount, or polarity is needed and not in hand. Never derive or guess a hardware spec; name the missing document and ask.
user-invocable: false
---

# Principle no invented hardware specs

A plausible number is worse than a missing one: the missing one stops the run, the plausible one moves the arm.

- Limits, units, geometry, inertia, mount, and polarity come from a vendor document or a measurement on this station. Nothing else counts: not a sibling model, not a forum post, not a value that makes the test pass.
- When the value is missing, stop. Name the document that would hold it (manual section, URDF, datasheet, CAD revision) and ask the operator. Do not ship a placeholder.
- Two sources disagree? That is a finding, not a choice to make. Vendor IK at 170 degrees vs URDF at 178 degrees left a gap that latched hold.
- Do not derive a spec from a scale factor. A scalar on joint limits keeps zero margin on any joint whose low bound is 0.0.
- Copy vendor files verbatim and put fixes in a patch file, so the next vendor drop shows what changed.
- Incident numbers are evidence from one station. Copying one into a default is inventing a spec.
