#!/usr/bin/env bash
# S1 helpers — faqat http://localhost:3200 (QA). Parollar test-accounts.json dan o'qiladi, chop etilmaydi.
BASE=${BASE:-http://localhost:3200}
ACC=${ACC:-/private/tmp/claude-501/s/379584054988/scratchpad/qa/test-accounts.json}
pw() { python3 -c "import json,sys;print(json.load(open('$ACC'))[sys.argv[1]]['password'],end='')" "$1"; }
action_fields() { # login sahifasidan no-JS server action maydonlari
  curl -s "$BASE/login" | python3 -c '
import sys,re,html
s=sys.stdin.read()
for n,v in re.findall(r"<input type=\"hidden\" name=\"(\$ACTION[^\"]*)\"(?: value=\"([^\"]*)\")?",s):
    print(n+"\t"+html.unescape(v))'
}
# login_raw LOGIN PASSWORD [NEXT] [extra curl args...] -> prints headers
login_raw() {
  local l="$1" p="$2" n="${3:-}"; shift 3 2>/dev/null || shift $#
  local args=()
  while IFS=$'\t' read -r k v; do args+=(--form-string "$k=$v"); done < <(action_fields)
  curl -s -D - -o /dev/null -X POST "$BASE/login" -H "Origin: $BASE" "${args[@]}" \
    --form-string "login=$l" --form-string "password=$p" --form-string "next=$n" "$@"
}
