#!/bin/bash
# Compile real Windows binaries with no dependency on an installed Windows SDK.
set -euo pipefail
runtime="$(cd "${1:?Pass MetalSharp-Wine.app}/Contents/MacOS" && pwd)"
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
export GRAPHICS_BACKEND=dxmt WINEMSYNC=1 WINEESYNC=0 WINEPREFIX="$work/prefix" WINEDEBUG=-all WINEDLLOVERRIDES='mscoree,mshtml='
trap '"$runtime/wineserver" -k || true; rm -rf "$work"' EXIT
linker="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/rust-lld"
for binary in wine wineserver; do
  /usr/bin/file -L "$runtime/$binary" | grep arm64
done
cd "$work"
cat > smoke.c <<'C'
int mainCRTStartup(void) {
    volatile unsigned value = 7;
    for (int i = 0; i < 3; ++i) value *= 2;
    return value + 1;
}
C
for target in aarch64 x86_64 i686; do
  clang --target="$target-pc-windows-msvc" -fno-stack-protector -c smoke.c -o smoke.obj
  "$linker" -flavor link /entry:mainCRTStartup /subsystem:console /nodefaultlib /out:"$target.exe" smoke.obj
  file "$target.exe"
  result=0
  "$runtime/wine" "$work/$target.exe" || result=$?
  if [[ "$result" != 57 ]]; then echo "FAIL $target returned $result"; failed=1; else echo "PASS $target"; fi
done
printf 'LIBRARY kernel32.dll\nEXPORTS\nLoadLibraryA\nGetProcAddress\nGetStdHandle\nWriteFile\nExitProcess\n' > kernel32.def
"$linker" -flavor link /lib /def:kernel32.def /machine:x64 /out:kernel32.lib
clang --target=x86_64-pc-windows-msvc -fno-stack-protector -c "$root/scripts/metal_probe.c" -o probe.obj
"$linker" -flavor link /entry:mainCRTStartup /subsystem:console /nodefaultlib /out:probe.exe probe.obj kernel32.lib
"$runtime/wine" "$work/probe.exe"
exit "${failed:-0}"
