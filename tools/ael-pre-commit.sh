#!/bin/sh
# Pre-commit AEL gate, wired through the .gitconfig [hook] sections
# (git >= 2.56) rather than .git/hooks — config hooks fire in worktrees
# too, where the hooks directory lives outside the repository.
#
# A commit that changes .ael/ against a base that already has it:
#   - plain:      `ael check --strict` exits 3 (model/readonly-spec) and
#                 blocks the commit — spec changes need architect review.
#   - architect:  `git -c ael.architect=true commit` runs check --yes
#                 --strict instead, accepting the spec change on the
#                 architect's say-so. CI runs the --yes form only (the
#                 ael-gate workflow): it cannot judge spec changes, so it
#                 accepts them and leaves the review to humans.
export AEL_NO_DAEMON=1

if [ "$(git config --type=bool ael.architect 2>/dev/null)" = "true" ]; then
  exec yarn ael check --yes --strict
fi

exec yarn ael check --strict
