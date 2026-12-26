---
title: "completion"
description: "Mencetak skrip pelengkapan shell"
slug: "/id/docs/commands/built-in/completion"
locale: "id"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Pelengkapan tab, termasuk nama-nama yang hanya diketahui oleh proyek Anda.

## Sinopsis {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Deskripsi {#description}

Daftar subperintah statis adalah bagian mudah dari pelengkapan dan bagian yang
kurang berguna — dua belas nama yang dapat dipelajari siapa saja dalam seminggu.
Apa yang sebenarnya tidak dapat diingat oleh seorang operator adalah host pada
`xec on hosts.<tab>`, yang berada dalam konfigurasi mereka, berubah saat mereka
menyuntingnya, dan tidak ada skrip yang dihasilkan sebelumnya yang dapat memuatnya.

Oleh karena itu, skrip yang dihasilkan bersifat tipis: pada setiap tekanan tab,
skrip meminta kandidat dari `xec completion --complete`. Hal tersebut memakan
satu proses per pelengkapan, yang merupakan kompromi yang dipilih oleh setiap CLI
modern — daftar yang ditanam saat instalasi akan langsung usang begitu Anda
menambahkan satu host baru.

## Instalasi {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Apa yang dilengkapi {#what-it-completes}

| Setelah | Kandidat |
|---|---|
| `xec ` | nama perintah |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | target yang dikonfigurasi, dan `local` |
| `xec run ` | tugas yang dikonfigurasi |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Di luar proyek, atau dengan konfigurasi yang tidak dapat diurai, pelengkapan
tidak menawarkan apa pun daripada melaporkan kesalahan: tombol tab yang mencetak
stack trace ke baris perintah jauh lebih buruk daripada tombol tab yang tidak
melakukan apa pun.

## Perintah Terkait {#related-commands}

- [config](config.md) - Tempat asal nama target dan tugas yang dilengkapi
