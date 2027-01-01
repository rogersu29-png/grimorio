"""Lectura de las imágenes guardadas por datos.py."""
import gzip, json, os, cv2, numpy as np
class Cartas:
    def __init__(s, d, grandes=False):
        s.filas = json.load(gzip.open(d + "/filas.json.gz", "rt")); s.tam = np.load(d + "/cartas.npy"); s.ini = np.concatenate([[0], np.cumsum(s.tam)[:-1]]); s.b = np.memmap(d + "/cartas.pack", np.uint8, "r")
        s.vale = np.nonzero(s.tam)[0]
        if grandes: g = json.load(open(d + "/grandes.json")); s.gk = [x[0] for x in g]; t = np.array([x[1] for x in g]); s.gt = t; s.gi = np.concatenate([[0], np.cumsum(t)[:-1]]); s.g = np.memmap(d + "/grandes.pack", np.uint8, "r")
    def __getitem__(s, k): return cv2.imdecode(np.asarray(s.b[s.ini[k]:s.ini[k] + s.tam[k]]), 1)
    def grande(s, j): return cv2.imdecode(np.asarray(s.g[s.gi[j]:s.gi[j] + s.gt[j]]), 1)
class Fondos:
    def __init__(s, d): s.t = np.array(json.load(open(d + "/fondos.json"))); s.i = np.concatenate([[0], np.cumsum(s.t)[:-1]]); s.b = np.memmap(d + "/fondos.pack", np.uint8, "r")
    def __len__(s): return len(s.t)
    def __getitem__(s, k): return cv2.imdecode(np.asarray(s.b[s.i[k]:s.i[k] + s.t[k]]), 1)
