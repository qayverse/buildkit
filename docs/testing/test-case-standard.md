# Test case standard

Each case records: case ID, feature/acceptance reference, risk, test level, preconditions, tenant/role, synthetic fixtures, actions, precise expected outcome, cleanup and automation status.

Include positive, negative and boundary examples. For errors, assert both safe user feedback and unchanged protected state. For tenant tests, prove foreign objects cannot be read, listed, updated or inferred. For concurrency, specify interleaving and expected consistency.

Execution records include revision, environment/tool versions, exact command or manual procedure, expected versus actual result and evidence. Use passed, failed, blocked or not run; do not confuse planned coverage with executed checks.
