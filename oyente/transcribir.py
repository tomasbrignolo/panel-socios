"""Transcribe audios de WhatsApp en esta Mac, sin subirlos a ningún lado.

Recibe por la entrada una lista JSON de rutas y devuelve un JSON {ruta: texto}.
Lo llama oyente.mjs; necesita el entorno de oyente/.venv (ver README.md).
"""
import json
import os
import sys


def main():
    rutas = json.load(sys.stdin)
    import imageio_ffmpeg  # trae su propio ffmpeg, no hace falta instalar nada más
    import mlx_whisper

    carpeta = os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe())
    enlace = os.path.join(carpeta, "ffmpeg")
    if not os.path.exists(enlace):
        os.symlink(imageio_ffmpeg.get_ffmpeg_exe(), enlace)
    os.environ["PATH"] = carpeta + os.pathsep + os.environ.get("PATH", "")

    salida = {}
    for ruta in rutas:
        try:
            r = mlx_whisper.transcribe(ruta, path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="es")
            salida[ruta] = r["text"].strip()
        except Exception as e:  # un audio roto no frena al resto
            print(f"No se pudo transcribir {os.path.basename(ruta)}: {e}", file=sys.stderr)
            salida[ruta] = ""
    json.dump(salida, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
