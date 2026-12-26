---
title: "doctor"
description: "Memeriksa lingkungan tempat xec berjalan"
slug: "/id/docs/commands/built-in/doctor"
locale: "id"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Melaporkan kondisi mesin dan proyek tempat xec akan dijalankan.

## Sinopsis {#synopsis}

```bash
xec doctor [options]
```

## Deskripsi {#description}

Semua hal yang dilaporkan perintah ini pernah menyebabkan kegagalan yang membingungkan di tempat lain: daemon docker yang tidak berjalan, versi Node yang terlalu lama untuk fitur penghapusan tipe (type stripping) yang diandalkan tugas `.ts`, direktori tanpa proyek di dalamnya, atau penyimpanan rahasia (secret store) yang hampir ter-commit ke repositori di sekitarnya. Masing-masing menghasilkan error saat digunakan, dirumuskan sesuai operasi mana yang pertama kali menemuinya — timeout, kegagalan spawn, atau error parsing yang jauh dari akar penyebabnya.

Bertanya secara langsung jauh lebih murah daripada menelusuri mundur dari stack trace. Bagi sebuah agen, yang tidak dapat melihat kondisi mesin secara langsung, ini adalah satu-satunya cara untuk mengetahui apa yang tersedia sebelum memilih cara mengerjakan sesuatu.

## Opsi {#options}

- `--deep` - Juga menghubungi daemon docker dan membaca konteks Kubernetes saat ini. Dinonaktifkan secara default karena keduanya dapat macet pada konfigurasi yang buruk, sedangkan mencari biner dan menanyakan versinya tidak akan macet.
- `-o, --output <format>` - `text` (default), `json`, `yaml`, `csv`

## Contoh {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Keluaran {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Setiap pemeriksaan membawa **id yang stabil** — `runtime.node`, `tool.docker`, `project`, `secrets` — yang seharusnya dicocokkan oleh skrip. Nama tampilannya ditujukan bagi manusia dan dapat berubah kata-katanya.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Laporan adalah jawabannya, sehingga dikirim ke stdout; ringkasan penutup dikirim ke stderr bersama narasi lainnya.

Tidak ada bagian di sini yang menyebutkan nama rahasia atau mencetak nilainya. Diagnostik yang harus Anda redaksi sebelum ditempelkan ke dalam issue bukanlah sebuah diagnostik.

## Kode Keluar {#exit-codes}

- `0` - Tidak ada pemeriksaan yang gagal. Peringatan (warning) tidak menyebabkan kegagalan: peringatan hanya menjelaskan sesuatu yang tidak ada namun tidak selalu dibutuhkan, sehingga tidak adanya `kubectl` tidak menghalangi `xec doctor && ./deploy.sh` di mesin tanpa klaster.
- `1` - Setidaknya satu pemeriksaan gagal.

## Perintah Terkait {#related-commands}

- [new](new.md) - Membuat proyek yang dilaporkan hilang oleh `doctor`
- [secrets](secrets.md) - Penyimpanan yang diperiksa oleh `doctor` agar dikecualikan dari git
