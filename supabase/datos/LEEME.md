# Textos propios en español

`textos-propios.json`: una carta por línea, `[oracle_id, nombre en inglés, texto en español]`. Son las cartas que no tienen texto oficial en español. Van en `oracles.own_es`; el oficial (`oracles.text_es`) manda siempre.

Cómo se hicieron (enero de 2027): las frases que ya salen en cartas oficiales recientes se tomaron de ahí; el resto lo tradujo Gemini con el vocabulario oficial y ejemplos parecidos, y Claude lo comprobó línea a línea con reglas (símbolos, números, términos) y leyendo muestras.

Para cargarlos en la base (con el número que devuelva la primera orden):

```sql
select net.http_get('https://raw.githubusercontent.com/rogersu29-png/grimorio/main/supabase/datos/textos-propios.json', timeout_milliseconds := 60000);

update public.oracles o set own_es = x.v->>2
from (select jsonb_array_elements(content::jsonb) v from net._http_response where id = 0) x
where o.oracle_id = (x.v->>0)::uuid and o.text_es is null and o.own_es is distinct from x.v->>2;
```

Si cambian las reglas de una carta, la base borra su traducción sola y se ve el original hasta que haya otra.
