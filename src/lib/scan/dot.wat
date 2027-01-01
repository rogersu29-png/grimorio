;; Producto de una huella (128 números de 16 bits, en $q) por $n filas de 128 números de 8 bits (desde $p). Deja cada total en $o.
;; Se compila con: npx -p wabt wat2wasm --output=dot.wasm dot.wat, y el resultado, en base64, va en dot.ts.
(module
  (memory (export "memory") 1)
  (func (export "dot") (param $q i32) (param $p i32) (param $n i32) (param $o i32) (local $x v128) (local $s v128)
    (block $fin (loop $fila
      (br_if $fin (i32.eqz (local.get $n)))
      (local.set $s (v128.const i32x4 0 0 0 0))
      (local.set $x (v128.load offset=0 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=0 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=16 (local.get $q))))))
      (local.set $x (v128.load offset=16 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=32 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=48 (local.get $q))))))
      (local.set $x (v128.load offset=32 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=64 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=80 (local.get $q))))))
      (local.set $x (v128.load offset=48 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=96 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=112 (local.get $q))))))
      (local.set $x (v128.load offset=64 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=128 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=144 (local.get $q))))))
      (local.set $x (v128.load offset=80 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=160 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=176 (local.get $q))))))
      (local.set $x (v128.load offset=96 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=192 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=208 (local.get $q))))))
      (local.set $x (v128.load offset=112 align=1 (local.get $p)))
      (local.set $s (i32x4.add (local.get $s) (i32x4.add
        (i32x4.dot_i16x8_s (i16x8.extend_low_i8x16_s (local.get $x)) (v128.load offset=224 (local.get $q)))
        (i32x4.dot_i16x8_s (i16x8.extend_high_i8x16_s (local.get $x)) (v128.load offset=240 (local.get $q))))))
      (local.set $s (i32x4.add (local.get $s) (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $s) (local.get $s))))
      (i32.store (local.get $o) (i32.add (i32x4.extract_lane 0 (local.get $s)) (i32x4.extract_lane 1 (local.get $s))))
      (local.set $p (i32.add (local.get $p) (i32.const 128)))
      (local.set $o (i32.add (local.get $o) (i32.const 4)))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br $fila)))))