---
title: "completion"
description: "Bir kabuk otomatik tamamlama betiği yazdırın"
slug: "/tr/docs/commands/built-in/completion"
locale: "tr"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Yalnızca projenizin bildiği adları da içeren sekme (tab) tamamlama özelliği.

## Özet {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Açıklama {#description}

Alt komutların statik bir listesi, tamamlamanın kolay ve daha az faydalı olan yarısıdır — herkesin bir haftada öğreneceği on iki ad. Bir operatörün gerçekte hatırlayamadığı şey, yapılandırmasında yaşayan, düzenlediğinde değişen ve hiçbir oluşturulmuş betiğin içinde barındıramayacağı `xec on hosts.<tab>` içindeki ana bilgisayar (host) adıdır.

Bu nedenle üretilen betik incedir: her sekme basışında adaylar için `xec completion --complete` komutuna sorar. Bu, her tamamlama başına bir süreç maliyetine yol açar ki modern CLI araçlarının üzerinde uzlaştığı ödünleşim budur — kurulum sırasında içine gömülen bir liste, ilk kez yeni bir ana bilgisayar eklediğiniz anda güncelliğini yitirir.

## Kurulum {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Neleri tamamlar {#what-it-completes}

| Şundan sonra | Adaylar |
|---|---|
| `xec ` | komut adları |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | yapılandırılmış hedefler ve `local` |
| `xec run ` | yapılandırılmış görevler |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Bir projenin dışında veya ayrıştırılamayan bir yapılandırmayla kullanıldığında, tamamlama bir hata bildirmek yerine hiçbir şey sunmaz: komut satırına bir yığın izi (stack trace) yazdıran bir sekme, hiçbir şey yapmayan bir sekmeden daha kötüdür.

## İlgili Komutlar {#related-commands}

- [config](config.md) - Tamamlanan hedef ve görev adlarının geldiği yer
