"""Deja los tres modelos listos para el navegador: entrada y salida en números normales y pesos a la mitad de tamaño."""
import sys, json, onnx, numpy as np
from onnx import TensorProto as T, helper as h, numpy_helper
def io32(m):
    """Los modelos ya reducidos esperan entradas de 16 bits; se añade la conversión dentro."""
    g = m.graph
    for v in list(g.input):
        if v.type.tensor_type.elem_type == T.FLOAT16:
            for n in g.node: n.input[:] = [v.name + "_16" if x == v.name else x for x in n.input]
            v.type.tensor_type.elem_type = T.FLOAT; g.node.insert(0, h.make_node("Cast", [v.name], [v.name + "_16"], to=T.FLOAT16, name="entra_" + v.name))
    for v in g.output:
        if v.type.tensor_type.elem_type == T.FLOAT16:
            for n in g.node: n.output[:] = [v.name + "_16" if x == v.name else x for x in n.output]; n.input[:] = [v.name + "_16" if x == v.name else x for x in n.input]
            v.type.tensor_type.elem_type = T.FLOAT; g.node.append(h.make_node("Cast", [v.name + "_16"], [v.name], to=T.FLOAT, name="sale_" + v.name))
    return m
def pesos16(m):
    """Guarda los pesos con la mitad de cifras y los devuelve a su tamaño al abrir el modelo. Las cuentas se hacen igual que antes."""
    g = m.graph; nuevos, pares = [], []
    for w in g.initializer:
        if w.data_type != T.FLOAT or np.prod(w.dims) < 64: continue
        a = numpy_helper.to_array(w)
        if np.abs(a).max() > 6e4: continue
        n = w.name; w.CopyFrom(numpy_helper.from_array(a.astype(np.float16), n + "_16")); nuevos.append(h.make_node("Cast", [n + "_16"], [n], to=T.FLOAT, name="peso_" + n))
    for n in g.node:  # este modelo lleva casi todos los pesos en nodos sueltos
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
    ilu, bor, tex, out = sys.argv[1:]
    onnx.save(io32(onnx.load(ilu)), f"{out}/ilustracion.onnx"); onnx.save(io32(onnx.load(bor)), f"{out}/bordes.onnx")
    m = onnx.load(tex); letras = next(p.value for p in m.metadata_props if p.key == "character").splitlines(); del m.metadata_props[:]
    onnx.save(pesos16(m), f"{out}/texto.onnx"); json.dump(letras, open(f"{out}/letras.json", "w"), ensure_ascii=False)
