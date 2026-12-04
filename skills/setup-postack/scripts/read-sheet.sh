#!/bin/sh
# Prints a postack sheet as clean text for session-start.sh.
# Usage: read-sheet.sh <sheet>
# Removes a UTF-8 BOM and CRLF line endings, and decodes UTF-16LE with a BOM.
# Exits 1 when the sheet is missing, unreadable, or cannot be decoded. The hook
# treats that as no sheet, so it stays on. Adapted from pstack (see NOTICE.md).
set -eu
# Treat the sheet as bytes, whatever the user's locale.
export LC_ALL=C
sheet=${1:-}
[ -f "$sheet" ] && [ -r "$sheet" ] || exit 1
utf16=false
if [ "$(od -An -tx1 -N2 < "$sheet" | tr -d ' \n')" = fffe ]; then
  # Check first: the pipeline below reports sed's status, not iconv's.
  iconv -f UTF-16LE -t UTF-8 < "$sheet" >/dev/null 2>&1 || exit 1
  utf16=true
fi
bom=$(printf '\357\273\277')
cr=$(printf '\r')
# The hook captures this output, and shells drop NUL bytes there. Dropping one
# could join text into a line the sheet never held, so NUL becomes \001.
if $utf16; then iconv -f UTF-16LE -t UTF-8 < "$sheet"; else cat < "$sheet"; fi |
  tr '\000' '\001' | sed -e "1s/^$bom//" -e "s/$cr\$//"
