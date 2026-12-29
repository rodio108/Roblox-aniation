#!/usr/bin/env python3
"""Stage 8 Presenter: wraps any 16:9 film MP4 inside a sleek dark laptop screen
centered on a vertical 9:16 (1080x1920) reel canvas with realistic handheld phone shake.

Usage:
  python3 scripts/present.py <input.mp4> <output_reel.mp4> [--shake 12] [--bg #0d111a]
"""
import argparse, os, shutil, subprocess, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input', help='Source 16:9 MP4 file')
    ap.add_argument('output', help='Output vertical 9:16 reel MP4 file')
    ap.add_argument('--shake', type=float, default=10.0, help='Handheld shake pixels (0 = static)')
    ap.add_argument('--bg', default='0x0e131f', help='Backdrop hex color')
    args = ap.parse_args()

    if not os.path.exists(args.input):
        sys.exit(f'Input not found: {args.input}')
    if not shutil.which('ffmpeg'):
        sys.exit('ffmpeg not found')

    s = args.shake
    # Smooth multi-frequency handheld drift (matches natural smartphone filming motion)
    ox = f"({s:.2f}*sin(t*1.31)+{s*0.5:.2f}*sin(t*2.77+1.2)+{s*0.25:.2f}*sin(t*5.13))"
    oy = f"({s*0.8:.2f}*sin(t*1.07+0.8)+{s*0.4:.2f}*sin(t*2.41+2.1)+{s*0.2:.2f}*sin(t*4.61))"

    # Compose sleek laptop lid/bezel + screen + keyboard deck over vertical 1080x1920 backdrop
    fg = (
        f"color=c={args.bg}:s=1080x1920:r=30[bg];"
        f"[0:v]scale=880:495:force_original_aspect_ratio=decrease,"
        f"pad=880:495:(ow-iw)/2:(oh-ih)/2:black[vid];"
        f"[vid]pad=916:546:18:24:color=0x161b26[lid];"
        f"color=c=0x262d3d:s=980x36:r=30[base];"
        f"[bg][lid]overlay=x=(W-w)/2+{ox}:y=(H-h)/2-20+{oy}:shortest=1[t1];"
        f"[t1][base]overlay=x=(W-w)/2+{ox}:y=(H-h)/2+266+{oy}:shortest=1,"
        f"format=yuv420p[outv]"
    )
    cmd = [
        'ffmpeg', '-y', '-loglevel', 'warning',
        '-i', args.input,
        '-filter_complex', fg,
        '-map', '[outv]', '-map', '0:a?',
        '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest', args.output,
    ]
    subprocess.run(cmd, check=True)
    print(f'reel created: {args.output}')

if __name__ == '__main__':
    main()
