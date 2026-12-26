---
title: "Kode error"
description: "Kode yang digunakan untuk mengidentifikasi suatu kegagalan"
slug: "/id/docs/commands/error-codes"
locale: "id"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Kode error {#error-codes}

Setiap kegagalan membawa `code`. Bagian inilah yang harus dicocokkan oleh skrip atau agen: pesannya ditulis untuk manusia dan dapat diubah redaksinya; kodenya adalah janji yang tetap.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

Dokumen error dikirim ke **stderr**, dan stdout tetap kosong saat terjadi kegagalan, sehingga pemanggil yang mengarahkan stdout ke file tidak akan pernah mendapati setengah pesan diagnostik di dalamnya.

## Mengapa kata-kata dan bukan angka {#why-words-and-not-numbers}

`XE0417` mengharuskan halaman ini dibuka di jendela lain untuk mengetahui artinya. `CONNECTION_FAILED` tidak. Kode jauh lebih sering dibaca daripada dicari di referensi, dan mengganti kode yang mudah dibaca menjadi angka hanya akan merusak setiap pencocok yang sudah ditulis terhadapnya tanpa manfaat apa pun.

Nomor error sistem — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — diteruskan apa adanya tanpa diterjemahkan. Istilah tersebut sudah menjadi kosakata yang dipahami oleh setiap operator dan setiap bahasa pemrograman.

## Daftar kode {#the-codes}

| Kode | Arti |
|---|---|
| `USER_ERROR` | Perintah diminta melakukan sesuatu yang tidak dapat dilakukannya; pesannya menjelaskan keseluruhan masalah. |
| `VALIDATION_ERROR` | Opsi atau argumen tidak memiliki bentuk yang diterima oleh perintah. |
| `CONFIG_ERROR` | Konfigurasi proyek hilang, tidak dapat dibaca, atau mendeskripsikan sesuatu yang tidak mungkin dilakukan. |
| `RESOURCE_NOT_FOUND` | Target, tugas, atau file bernama tertentu tidak ada. |
| `COMMAND_FAILED` | Perintah berjalan di target dan keluar dengan status bukan nol. |
| `TIMEOUT_ERROR` | Perintah masih berjalan ketika batas waktunya habis. |
| `MAX_BUFFER_EXCEEDED` | Perintah menghasilkan output melebihi batas buffer; gunakan streaming sebagai gantinya. |
| `OPERATION_FAILED` | Operasi yang dilakukan oleh alat ini sendiri — seperti penyalinan atau transfer — tidak selesai. |
| `CONNECTION_FAILED` | Target tidak dapat dijangkau atau menolak koneksi. |
| `ADAPTER_ERROR` | Adapter untuk tipe target ini tidak dapat menjalankan permintaan. |
| `DOCKER_ERROR` | Docker menolak operasi tersebut, atau daemon tidak dapat dijangkau. |
| `KUBERNETES_ERROR` | Klaster menolak operasi tersebut, atau kubectl tidak dapat menjangkaunya. |
| `NETWORK_ERROR` | Operasi jaringan gagal karena alasan yang tidak dapat diklasifikasikan oleh adapter. |
| `CONTEXT_ERROR` | Target menyebut konteks klaster atau kubeconfig yang tidak ada. |
| `TASK_ERROR` | Tugas yang dikonfigurasi gagal, atau didefinisikan dengan cara yang tidak dapat dijalankan. |
| `RECIPE_ERROR` | Resep gagal, atau didefinisikan dengan cara yang tidak dapat dijalankan. |
| `MODULE_ERROR` | Skrip atau modul tidak dapat dimuat. |
| `FILESYSTEM_ERROR` | Operasi file gagal karena alasan tanpa kode yang lebih spesifik. |
| `SECRET_NOT_FOUND` | Tidak ada secret yang disimpan dengan nama tersebut. |
| `GET_ERROR` | Secret ada tetapi tidak dapat dibaca dari penyimpanan. |
| `SET_ERROR` | Secret tidak dapat ditulis ke penyimpanan. |
| `DELETE_ERROR` | Secret tidak dapat dihapus dari penyimpanan. |
| `LIST_ERROR` | Penyimpanan tidak dapat didaftar isinya. |
| `DECRYPTION_FAILED` | Catatan ditemukan tetapi tidak dapat didekripsi; frasa sandi atau mesinnya berbeda. |
| `STORAGE_ACCESS_ERROR` | Direktori penyimpanan secret tidak dapat dibaca atau ditulis. |
| `GIT_OPERATION_FAILED` | Penyedia secret git tidak dapat menyelesaikan operasi git. |
| `TEAM_MEMBER_NOT_FOUND` | Tidak ada anggota tim yang terdaftar dengan nama tersebut. |
| `UNKNOWN_ERROR` | Kegagalan tidak dikenali; pesan dan, dengan --verbose, stack trace adalah satu-satunya informasi yang tersedia. |

## Kode keluar {#exit-codes}

Kode mengidentifikasi *apa* yang gagal; status keluar hanya menyatakan apakah ada sesuatu yang gagal. Keduanya sengaja dipisahkan — shell dapat bertindak berdasarkan satu hal dan program berdasarkan hal lainnya.

- `0`: berhasil.
- Status keluar bukan nol yang valid dari perintah anak dipertahankan ketika operasi mengekspos kegagalan tersebut, termasuk eksekusi `on`/`in` pada satu target.
- Error Ops bertipe dipetakan ke `2`–`9`; error sistem file dipetakan ke `10`–`13`.
- `130` / `143`: pembatalan oleh `SIGINT` / `SIGTERM` setelah pembersihan.
- `1`: kegagalan lain yang tidak terklasifikasi.

Lihat [pemetaan lengkap](cli-reference.md#exit-codes). Pengidentifikasi error dan kode keluar proses adalah kontrak yang terpisah; `KUBERNETES_ERROR`, misalnya, bukan merupakan status numerik.

## Menambahkan kode {#adding-a-code}

Kode adalah sebuah janji, sehingga daftarnya dikunci: `error-codes.test.ts` akan gagal jika ada kode yang dihapus, jika dua kode mendeskripsikan gagasan yang sama, atau jika kode sumber mengeluarkan kode yang tidak dijelaskan oleh katalog. Kode yang dapat dilihat pemanggil adalah kode yang mungkin mereka jadikan acuan pencocokan.
