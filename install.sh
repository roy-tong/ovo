#!/bin/sh
# OVO Lab single-binary launcher installer (POSIX: macOS / Linux)
# Usage: curl -fsSL https://roy-tong.github.io/ovo/install.sh | sh
set -eu

OVO_HOME="${OVO_HOME:-$HOME/.ovo}"
OVO_BIN_DIR="$OVO_HOME/bin"
REPO="${OVO_LAUNCHER_REPO:-roy-tong/ovo-lab}"
VERSION="${OVO_LAUNCHER_VERSION:-latest}"
DRY_RUN="${OVO_INSTALL_DRY_RUN:-0}"

detect_target() {
  os="$(uname -s)"
  arch="$(uname -m)"
  case "$os" in
    Darwin) os_part="apple-darwin" ;;
    Linux)  os_part="unknown-linux-gnu" ;;
    *)
      echo "ovo install: unsupported OS '$os'. Use pipx/uv or build from source." >&2
      exit 1
      ;;
  esac
  case "$arch" in
    arm64|aarch64) arch_part="aarch64" ;;
    x86_64|amd64)  arch_part="x86_64" ;;
    *)
      echo "ovo install: unsupported CPU architecture '$arch'." >&2
      exit 1
      ;;
  esac
  echo "${arch_part}-${os_part}"
}

download() {
  url="$1"
  out="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$out"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$out" "$url"
  else
    echo "ovo install: neither curl nor wget is available." >&2
    exit 1
  fi
}

verify_sha256() {
  file="$1"
  expected="$2"
  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$file" | awk '{print $1}')"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$file" | awk '{print $1}')"
  else
    echo "ovo install: sha256sum/shasum not found; refusing unverified binary." >&2
    exit 1
  fi
  if [ "$actual" != "$expected" ]; then
    echo "ovo install: SHA-256 mismatch (expected $expected, got $actual)." >&2
    exit 1
  fi
}

target="$(detect_target)"
asset="ovo-${target}.tar.gz"
if [ "$VERSION" = "latest" ]; then
  base_url="https://github.com/${REPO}/releases/latest/download"
else
  base_url="https://github.com/${REPO}/releases/download/${VERSION}"
fi

if [ "$DRY_RUN" = "1" ]; then
  echo "DRY_RUN target=${target} asset=${asset} url=${base_url}/${asset} dest=${OVO_BIN_DIR}/ovo"
  exit 0
fi

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT INT TERM

mkdir -p "$OVO_BIN_DIR"
echo "Downloading ${asset}..."
download "${base_url}/${asset}" "$tmp_dir/${asset}"
download "${base_url}/SHA256SUMS" "$tmp_dir/SHA256SUMS"

expected="$(awk -v a="$asset" '$2 == a || $2 == "*"a {print $1}' "$tmp_dir/SHA256SUMS" | head -n 1)"
if [ -z "$expected" ]; then
  echo "ovo install: checksum entry for ${asset} not found in SHA256SUMS." >&2
  exit 1
fi
verify_sha256 "$tmp_dir/${asset}" "$expected"

tar -xzf "$tmp_dir/${asset}" -C "$tmp_dir"
install -m 755 "$tmp_dir/ovo" "$OVO_BIN_DIR/ovo"

"$OVO_BIN_DIR/ovo" doctor --fix >/dev/null 2>&1 || true

case ":$PATH:" in
  *":$OVO_BIN_DIR:"*) ;;
  *)
    echo "Add OVO to your PATH:"
    echo "  export PATH=\"$OVO_BIN_DIR:\$PATH\""
    ;;
esac

echo "Installed OVO launcher to $OVO_BIN_DIR/ovo"
echo "Next: ovo install all && ovo connect"
