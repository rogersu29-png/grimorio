"""Deja los modelos listos para el navegador: guarda los pesos con la mitad de cifras. Las cuentas se hacen igual que antes.
Uso: python modelos.py busca.onnx ojo.onnx [texto_original.onnx] carpeta"""
import sys, os, json, onnx, numpy as np
from onnx import TensorProto as T, helper as h, numpy_helper
def pesos16(m):
    g = m.graph; nuevos, pares = [], []
    for w in g.initializer:
        if w.data_type != T.FLOAT or np.prod(w.dims) < 64: continue
        a = numpy_helper.to_array(w)
        if np.abs(a).max() > 6e4: continue
        n = w.name; w.CopyFrom(numpy_helper.from_array(a.astype(np.float16), n + "_16")); nuevos.append(h.make_node("Cast", [n + "_16"], [n], to=T.FLOAT, name="peso_" + n))
    for n in g.node:  # el lector de texto lleva casi todos los pesos en nodos sueltos
        if n.op_type != "Constant" or n.attribute[0].name != "value" or n.attribute[0].t.data_type != T.FLOAT or np.prod(n.attribute[0].t.dims) < 64: continue
        a = numpy_helper.to_array(n.attribute[0].t)
        if np.abs(a).max() > 6e4: continue
        o = n.output[0]; n.attribute[0].t.CopyFrom(numpy_helper.from_array(a.astype(np.float16))); n.output[0] = o + "_16"; pares.append((o + "_16", o))
    for k in range(len(g.node) - 1, -1, -1):
        for de, a in pares:
            if g.node[k].op_type == "Constant" and g.node[k].output[0] == de: g.node.insert(k + 1, h.make_node("Cast", [de], [a], to=T.FLOAT, name="peso_" + a)); break
    sobra = {n.output[0] for n in nuevos}; [g.input.remove(i) for i in list(g.input) if i.name in sobra]
    for n in reversed(nuevos): g.node.insert(0, n)
    return m
if __name__ == "__main__":
    *modelos, out = sys.argv[1:]
    for f, n in zip(modelos, ("busca.onnx", "ojo.onnx", "texto.onnx")):
        m = onnx.load(f)
        if n == "texto.onnx": letras = next(p.value for p in m.metadata_props if p.key == "character").splitlines(); del m.metadata_props[:]; json.dump(letras, open(f"{out}/letras.json", "w"), ensure_ascii=False)
        onnx.save(pesos16(m), f"{out}/{n}"); print(n, round(os.path.getsize(f"{out}/{n}") / 1e6, 2), "MB")
