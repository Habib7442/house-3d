# Cuts the short LinkedIn version from day.mp4 and night.mp4. Run: python tools/video/short.py
import subprocess, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'videos'))
FADE = 0.4
CUTS = [  # file (0 day, 1 night), start, seconds
    (0, 1.0, 8.0), (0, 13.5, 5.5), (0, 20.6, 4.2), (0, 30.3, 3.2), (0, 80.4, 3.2), (0, 95.5, 3.0), (0, 147.6, 5.9),
    (1, 4.4, 4.2), (1, 13.5, 5.3), (1, 20.6, 4.2), (1, 80.4, 3.2), (1, 150.2, 6.4)]
args = []
for f, s, d in CUTS: args += ['-ss', str(s), '-t', str(d), '-i', ['day.mp4', 'night.mp4'][f]]
g, last, t = [], '[0:v]', CUTS[0][2]
for i, (_, _, d) in enumerate(CUTS[1:], 1):
    t -= FADE; g.append(f'{last}[{i}:v]xfade=transition=fade:duration={FADE}:offset={t:.3f}[x{i}]'); last = f'[x{i}]'; t += d
bt = 'bt709'
subprocess.run(['ffmpeg', '-y', '-v', 'error', *args, '-filter_complex', ';'.join(g), '-map', last, '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
    '-colorspace', bt, '-color_primaries', bt, '-color_trc', bt, '-movflags', '+faststart', 'house-walkthrough-short.mp4'], check=True)
print('seconds', round(t, 1))
