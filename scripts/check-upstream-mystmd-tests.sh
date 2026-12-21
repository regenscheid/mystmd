#!/usr/bin/env bash

set -euo pipefail

REMOTE_URL="${1:-https://github.com/jupyter-book/mystmd.git}"
WORKDIR="${2:-/tmp/mystmd-upstream-check}"

echo "[info] Remote: ${REMOTE_URL}"
echo "[info] Workdir: ${WORKDIR}"

GLOBAL_NODE_MODULES_DIR="$(npm root -g)"
GLOBAL_MYSTMD_LINK="${GLOBAL_NODE_MODULES_DIR}/mystmd"
GLOBAL_LINK_BEFORE=""

if [[ -L "${GLOBAL_MYSTMD_LINK}" ]]; then
  GLOBAL_LINK_BEFORE="$(readlink -f "${GLOBAL_MYSTMD_LINK}")"
fi

echo "[info] Global mystmd link before: ${GLOBAL_LINK_BEFORE:-<none>}"

if [[ -d "${WORKDIR}/.git" ]]; then
  echo "[info] Existing checkout found, refreshing..."
  git -C "${WORKDIR}" fetch --all --prune
  git -C "${WORKDIR}" reset --hard origin/main
else
  echo "[info] Cloning fresh checkout..."
  rm -rf "${WORKDIR}"
  git clone "${REMOTE_URL}" "${WORKDIR}"
fi

echo "[info] Upstream HEAD: $(git -C "${WORKDIR}" rev-parse --short HEAD)"

pushd "${WORKDIR}" >/dev/null

echo "[step] bun install"
bun install

echo "[step] turbo build (forced)"
npx turbo build --force

echo "[step] copy mystmd version"
bun run --cwd packages/mystmd copy:version

echo "[step] run mystmd vitest"
set +e
(cd packages/mystmd && npx vitest run)
TEST_EXIT=$?
set -e

popd >/dev/null

GLOBAL_LINK_AFTER=""
if [[ -L "${GLOBAL_MYSTMD_LINK}" ]]; then
  GLOBAL_LINK_AFTER="$(readlink -f "${GLOBAL_MYSTMD_LINK}")"
fi

echo "[info] Global mystmd link after:  ${GLOBAL_LINK_AFTER:-<none>}"

if [[ "${GLOBAL_LINK_BEFORE}" != "${GLOBAL_LINK_AFTER}" ]]; then
  echo "[warn] Global mystmd link changed during run."
  exit 2
fi

if [[ ${TEST_EXIT} -eq 0 ]]; then
  echo "[done] Upstream mystmd tests passed."
else
  echo "[done] Upstream mystmd tests finished with failures (exit ${TEST_EXIT})."
fi

exit ${TEST_EXIT}
