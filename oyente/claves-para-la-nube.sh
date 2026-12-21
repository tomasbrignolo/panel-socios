#!/bin/bash
# Junta las claves del oyente que están en el llavero de esta Mac y las deja en el portapapeles,
# listas para pegar en GitHub → Settings → Secrets and variables → Actions → OYENTE_CLAVES.
# No muestra ninguna clave en pantalla. Correrlo de nuevo cada vez que cambie una clave.
python3 - <<'PY' | pbcopy
import json, subprocess, sys
claves = {}
for cuenta in ['panel', 'fudo-key', 'fudo-secret', 'listas', 'instagram', 'anthropic', 'vapid']:
    r = subprocess.run(['security', 'find-generic-password', '-s', 'yamandu-oyente', '-a', cuenta, '-w'], capture_output=True, text=True)
    if not r.stdout.strip():
        sys.exit(f'Falta "{cuenta}" en el llavero: no se copió nada.')
    claves[cuenta] = r.stdout.strip()
print(json.dumps(claves), end='')
PY
[ "${PIPESTATUS[0]}" = 0 ] && echo "Listo: las 7 claves quedaron copiadas. Pegalas en GitHub." || { pbcopy </dev/null; echo "No se copió nada."; }
