"""Cuánto tarda en entrenar cada red en esta máquina. Temporal."""
import time, torch, timm, os, platform
print(platform.machine(), os.cpu_count(), torch.__version__, torch.get_num_threads(), flush=True); print(open('/proc/cpuinfo').read().split('\n\n')[0][:700], flush=True)
def mide(nombre, h, w, b=32, n=8, amp=False):
    m = timm.create_model(nombre, pretrained=False, num_classes=0).to(memory_format=torch.channels_last).train(); o = torch.optim.AdamW(m.parameters(), 1e-3); x = torch.randn(b, 3, h, w).to(memory_format=torch.channels_last)
    for i in range(n + 2):
        if i == 2: t = time.time()
        with torch.autocast('cpu', dtype=torch.bfloat16, enabled=amp): y = m(x); l = (y.float() ** 2).mean()
        o.zero_grad(); l.backward(); o.step()
    e = b * n / (time.time() - t); m.eval()
    with torch.inference_mode():
        m(x); t = time.time()
        for _ in range(4): m(x)
    print(f"{nombre:40} {h}x{w} amp={amp} entrena {e:6.1f}/s usa {b*4/(time.time()-t):6.1f}/s {sum(p.numel() for p in m.parameters())/1e6:.2f}M", flush=True)
for amp in (False, True):
    for nombre, h, w, b in [('tf_efficientnet_lite0', 224, 160, 32), ('mobilenetv4_conv_small', 224, 160, 32), ('mobilenetv4_conv_medium', 224, 160, 32), ('mobilenetv3_large_100', 224, 160, 32), ('tf_efficientnet_lite0', 448, 320, 16), ('mobilenetv4_conv_small', 512, 384, 8)]:
        try: mide(nombre, h, w, b, amp=amp)
        except Exception as e: print(nombre, e, flush=True)
