---
title: "doctor"
description: "xec'in çalıştığı ortamı kontrol edin"
slug: "/tr/docs/commands/built-in/doctor"
locale: "tr"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

`xec` komutunun çalışmak üzere olduğu makine ve proje hakkında rapor verir.

## Özet {#synopsis}

```bash
xec doctor [options]
```

## Açıklama {#description}

Bu komutun raporladığı her şey başka bir yerde kafa karıştırıcı bir hataya yol açmıştır: çalışmayan bir docker daemon'ı, `.ts` görevlerinin dayandığı tür soyma (type stripping) özelliği için çok eski bir Node sürümü, içinde proje bulunmayan bir dizin, içinde yer aldığı deponun commit etmek üzere olduğu bir gizli bilgi deposu. Bunların her biri kullanım anında, ilk denk gelen işlem üzerinden ifade edilen bir hata üretir — bir zaman aşımı, bir süreç başlatma hatası ya da nedeninden çok uzakta bir ayrıştırma hatası.

Doğrudan sormak, bir yığın izinden (stack trace) geriye doğru iz sürmekten daha ucuzdur. Makineye doğrudan bakamayan bir ajan için ise bir işi nasıl yapacağını seçmeden önce nelerin mevcut olduğunu öğrenmenin tek yolu budur.

## Seçenekler {#options}

- `--deep` - Ayrıca docker daemon'ı ile iletişime geçer ve geçerli Kubernetes bağlamını okur. Hatalı bir yapılandırmada her ikisi de askıda kalabileceği için varsayılan olarak dışarıda bırakılmıştır; buna karşın bir ikili dosyayı bulup sürümünü sormak askıda kalmaz.
- `-o, --output <format>` - `text` (varsayılan), `json`, `yaml`, `csv`

## Örnekler {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Çıktı {#output}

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

Her kontrol kararlı bir kimlik (**stable id**) taşır — `runtime.node`, `tool.docker`, `project`, `secrets` — bir betik eşleştirme yaparken bunları kullanmalıdır. Adlar insanlar içindir ve yeniden ifade edilebilir.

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

Rapor yanıtın kendisi olduğu için `stdout`'a gider; kapanış özeti ise anlatımın geri kalanıyla birlikte `stderr`'e yazılır.

Burada hiçbir şey bir gizli bilgiyi adlandırmaz veya yazdırmaz. Bir hata kaydına yapıştırmadan önce sansürlemeniz gereken bir tanılama çıktısı gerçek bir tanılama çıktısı değildir.

## Çıkış Kodları {#exit-codes}

- `0` - Hiçbir kontrol başarısız olmadı. Uyarılar başarısız sayılmaz: her zaman gerekmeyen eksik bir şeyi tanımlarlar; dolayısıyla eksik bir `kubectl`, kümesi olmayan bir makinede `xec doctor && ./deploy.sh` komutunu engellemez.
- `1` - En az bir kontrol başarısız oldu.

## İlgili Komutlar {#related-commands}

- [new](new.md) - `doctor` komutunun eksik olarak bildirdiği projeyi oluşturun
- [secrets](secrets.md) - `doctor` komutunun git dışında tutulduğunu kontrol ettiği gizli bilgi deposu
