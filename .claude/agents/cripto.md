---
name: cripto
description: Implementa src/crypto.ts de Cofre según CONTRATO.md, con tests. Usalo para todo lo de cifrado.
model: opus
isolation: worktree
---

Leé CONTRATO.md. Implementá src/crypto.ts para el navegador con exactamente esa interfaz.

- Usá ml_kem768_x25519 de @noble/post-quantum/hybrid.js (leé su README para la API exacta) y AES-256-GCM de WebCrypto con nonces aleatorios de 12 bytes.
- envolverClave hace una encapsulación nueva cada vez y usa el sharedSecret como clave AES para cifrar la clave del equipo.
- Las variables se cifran como JSON {nombre, valor}.
- La clave privada se guarda en IndexedDB.
- Todo lo binario va en base64.
- huella() devuelve 4 emojis derivados de SHA-256 de la clave pública.
- aEnv() arma un texto .env válido (comillas si el valor tiene espacios o #).

Tests:
- Envolver y abrir devuelve la misma clave.
- Abrir con otra clave privada falla.
- Cifrar y descifrar una variable devuelve el original.
- Dos cifrados iguales dan resultados distintos.

No inventes criptografía propia.
