---
title: "Hata kodları"
description: "Bir hatanın tanımlanabileceği hata kodları"
slug: "/tr/docs/commands/error-codes"
locale: "tr"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Hata kodları {#error-codes}

Her hata bir `code` taşır. Bir betiğin veya bir ajanın eşleştirme yapması
gereken kısım budur: ileti bir kişi için yazılmıştır ve yeniden ifade edilebilir;
kod ise bir sözleşmedir.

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

Hata belgesi **stderr**'e gider ve hata durumunda stdout boş kalır;
böylece stdout'u bir dosyaya yönlendiren bir çağıran, içinde asla yarım
kalmış bir tanılama çıktısı bulmaz.

## Neden sayılar değil de kelimeler {#why-words-and-not-numbers}

`XE0417` kodunun ne anlama geldiğini anlamak için bu sayfanın başka bir
pencerede açık olması gerekir. `CONNECTION_FAILED` içinse gerekmez. Kodlar
bakılıp aranmaktan çok daha sık okunur ve okunabilir olanları sayılarla
değiştirmek, hiçbir kazanç sağlamadan onlara karşı yazılmış her eşleştiriciyi
bozacaktır.

Sistem hata numaraları — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` —
çevrilmek yerine olduğu gibi geçirilir. Bunlar zaten her operatörün ve her
dilin bildiği bir söz dağarcığıdır.

## Kodlar {#the-codes}

| Kod | Anlam |
|---|---|
| `USER_ERROR` | Komuttan yapamayacağı bir şey istendi; ileti tüm durumu açıklar. |
| `VALIDATION_ERROR` | Bir seçenek veya argüman, komutun kabul ettiği biçimde değildi. |
| `CONFIG_ERROR` | Proje yapılandırması eksik, okunamıyor veya olanaksız bir şeyi tanımlıyor. |
| `RESOURCE_NOT_FOUND` | Adlandırılmış bir hedef, görev veya dosya mevcut değil. |
| `COMMAND_FAILED` | Komut hedefte çalıştı ve sıfır olmayan bir çıkış koduyla sonlandı. |
| `TIMEOUT_ERROR` | Süresi dolduğunda komut hâlâ çalışıyordu. |
| `MAX_BUFFER_EXCEEDED` | Komut arabelleğin izin verdiğinden daha fazla çıktı üretti; bunun yerine akış olarak izleyin. |
| `OPERATION_FAILED` | Bu aracın bizzat gerçekleştirdiği bir işlem — bir kopyalama, bir aktarım — tamamlanmadı. |
| `CONNECTION_FAILED` | Hedefe ulaşılamadı veya hedef bağlantıyı reddetti. |
| `ADAPTER_ERROR` | Bu hedef türü için bağdaştırıcı isteği yerine getiremedi. |
| `DOCKER_ERROR` | Docker işlemi reddetti veya daemon'a ulaşılamıyor. |
| `KUBERNETES_ERROR` | Küme işlemi reddetti veya kubectl kümeye ulaşamadı. |
| `NETWORK_ERROR` | Bir ağ işlemi bağdaştırıcının sınıflandıramadığı bir nedenle başarısız oldu. |
| `CONTEXT_ERROR` | Hedef, mevcut olmayan bir küme bağlamını veya kubeconfig dosyasını adlandırıyor. |
| `TASK_ERROR` | Yapılandırılmış bir görev başarısız oldu veya çalışamayacak şekilde tanımlanmış. |
| `RECIPE_ERROR` | Bir tarif (recipe) başarısız oldu veya çalışamayacak şekilde tanımlanmış. |
| `MODULE_ERROR` | Bir betik veya modül yüklenemedi. |
| `FILESYSTEM_ERROR` | Bir dosya işlemi daha özgün bir kodu olmayan bir nedenle başarısız oldu. |
| `SECRET_NOT_FOUND` | Bu ad altında kayıtlı bir gizli bilgi yok. |
| `GET_ERROR` | Gizli bilgi mevcut ancak depodan okunamadı. |
| `SET_ERROR` | Gizli bilgi depoya yazılamadı. |
| `DELETE_ERROR` | Gizli bilgi depodan kaldırılamadı. |
| `LIST_ERROR` | Depo listelenemedi. |
| `DECRYPTION_FAILED` | Kayıt bulundu ancak şifresi çözülemedi; parola ifadesi veya makine farklı. |
| `STORAGE_ACCESS_ERROR` | Gizli bilgi deposu dizini okunamıyor veya yazılamıyor. |
| `GIT_OPERATION_FAILED` | Git gizli bilgi sağlayıcısı bir git işlemini tamamlayamadı. |
| `TEAM_MEMBER_NOT_FOUND` | Bu ad altında kayıtlı bir ekip üyesi yok. |
| `UNKNOWN_ERROR` | Hata tanınmadı; yalnızca ileti ve `--verbose` ile yığın izi (stack) mevcuttur. |
## Çıkış kodları {#exit-codes}

Kod *neyin* başarısız olduğunu tanımlar; çıkış durumu ise yalnızca bir şeyin
başarısız olup olmadığını söyler. Bunlar bilerek ayrı tutulmuştur — bir kabuk
biri üzerinde, bir program ise diğeri üzerinde işlem yapabilir.

- `0`: başarı.
- İşlem bu hatayı ortaya koyduğunda (tek hedefli `on`/`in` yürütmesi dahil)
  bir alt komutun geçerli sıfır olmayan çıkış durumu korunur.
- Türlendirilmiş Ops hataları `2`–`9` değerlerine; dosya sistemi sistem hataları `10`–`13` değerlerine eşlenir.
- `130` / `143`: temizleme sonrasında `SIGINT` / `SIGTERM` ile iptal.
- `1`: aksi halde sınıflandırılmamış bir hata.

[Tam eşlemeye](cli-reference.md#exit-codes) bakın. Hata tanımlayıcıları ve
süreç çıkış kodları ayrı sözleşmelerdir; örneğin `KUBERNETES_ERROR` tek başına
sayısal bir durum değildir.

## Kod ekleme {#adding-a-code}

Bir kod bir sözleşmedir, bu nedenle liste sabitlenmiştir: bir kod kaldırılırsa,
iki kod aynı fikri tanımlarsa veya kaynak kataloğun tanımlamadığı bir kod yayarsa
`error-codes.test.ts` başarısız olur. Çağıranın görebildiği bir kod, üzerinde
eşleştirme yapabileceği bir koddur.
