# Changelog

## Unreleased

## [0.13.11] - 2026-12-30

- Include adjacent source maps and the sources they reference in the npm package.

## [0.13.6] - 2026-12-26

- Require the OpenSSH prefix for both single-digit and multi-digit versions when checking extension support. Test Unix socket forwarding, listener cancellation and rejection of an unrelated server with a numeric banner.

## [0.13.0] - 2026-11-15

- Remove external runtime dependencies: native IEEE-P1363 signatures replace ASN.1 conversion, and bounded owned OpenSSH bcrypt key derivation uses native SHA512 with preserved attribution.

- Introduce the standalone SSH owner for Xec 0.13.0: connections, trust, leases,
  channels, SFTP and forwarding.

- Replace optional compiled transport cryptography with capability-checked native
  AES-GCM and, where available, OpenSSH ChaCha20-Poly1305.

- Bound protocol credit, rekeying, key decoding, agent messages, pending operations
  and directory traversal. Preserve unknown remote outcomes and exact API data.

- Recheck host trust on reuse; protect first-use writes, revoked keys and bounded
  host-pattern matching.

- Stage downloaded files before replacement and reject unsafe destinations.

- Remove the public transport escape hatch, legacy algorithms, compression,
  Pageant/Cygwin helpers and compatibility aliases.

See [the comparison and migration guide](../../website/docs/ssh/comparison.md).
