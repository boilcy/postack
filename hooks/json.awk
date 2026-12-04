# JSON string escaping for the Antigravity hook. POSIX awk, run under LC_ALL=C.
# Adapted from pstack hooks/json.awk (MIT).

# Escapes s as JSON string content: backslash, double quote, tab, and carriage
# return are escaped, and other control characters are dropped.
function esc(s,    out, i, c) {
  if (!esc_ready) {
    for (i = 1; i < 32; i++) esc_ctl[sprintf("%c", i)] = 1
    esc_ctl[sprintf("%c", 127)] = 1
    delete esc_ctl["\t"]
    delete esc_ctl["\r"]
    esc_ready = 1
  }
  out = ""
  for (i = 1; i <= length(s); i++) {
    c = substr(s, i, 1)
    if (c == "\\") out = out "\\\\"
    else if (c == "\"") out = out "\\\""
    else if (c == "\t") out = out "\\t"
    else if (c == "\r") out = out "\\r"
    else if (!(c in esc_ctl)) out = out c
  }
  return out
}
