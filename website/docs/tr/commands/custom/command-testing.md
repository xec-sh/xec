---
title: "Komut Testi"
description: "Dinamik komutları Vitest, genel Xec API'leri ve gerçek CLI üzerinden doğrulayın"
slug: "/tr/docs/commands/custom/command-testing"
locale: "tr"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Komut Testi {#command-testing}

Uygulama mantığını Vitest ile test edin; ardından keşif, argüman ayrıştırma, çıktı ve çıkış durumunu doğrulamak için kurulu CLI'ı çalıştırın. `@xec-sh/testing` tek kullanımlık SSH ve Kubernetes fikstürleri ile ikili dosya algılama sağlar. Komut sahte nesneleri (mock), `createTestConfig`, `captureOutput` veya alternatif bir test çalıştırıcısı dışa aktarmaz.

## Uygulama Referansı {#implementation-reference}

Genel dışa aktarımlar `packages/testing/src/index.ts` dosyasındadır. CLI'ın kendi `apps/xec/test/globals-parity.test.ts` dosyası, derlenmiş giriş noktasının nasıl test edildiğini gösterir. Uygulamalar, özel CLI komut sınıflarını içe aktarmadan kendi genel `.xec/commands` sözleşmelerini test etmelidir.

## Test Mimarisi {#testing-architecture}

### Test Yapısı {#test-structure}

[Proje kayıt defterini](../../introduction/installation.md#project-installation) yapılandırın ve yardımcı paketi gerekli Vitest çalıştırıcısıyla birlikte yükleyin.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Çalıştırıcı Node `^22.12.0 || ^24.0.0 || >=26.0.0` sürümünü gerektirir; Xec CLI'ı çalıştırmak da Node 22.18 veya daha yeni bir sürüm gerektirir. Örnekleri normal `*.test.ts` dosyalarına koyun.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Birim Testi {#unit-testing}

### Komut Mantığını Test Etme {#testing-command-logic}

Ayrıştırma ve iş kurallarını uygulama işlevlerinde tutun. Gözlemlenebilir sonuçlarını veya hatalarını test edin; doğrulama ifadesinin (assertion) içine uygulamanın kendisini kopyalamaktan kaçının.

### Bağımlılıkları Taklit Etme {#mocking-dependencies}

İzolasyon gerektiğinde bir uygulama bağımlılığı enjekte edin. `$` veya sahte bir Xec hedefi üzerinde yöntemler uydurmak yerine gerçek çağrılabilir sözleşmeyi taklit (mock) edin.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Entegrasyon Testi {#integration-testing}

### Gerçek Yürütme ile Test Etme {#testing-with-real-execution}

`describeSSH` adlandırılmış fikstürü seçer, gerektiğinde başlatır ve Vitest yaşam döngüsü kancalarını kaydeder. Aşağıdaki örnek bir entegrasyon testidir: Docker gerektirir ve yardımcının `alpine-apk` fikstürünü kullanır.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Docker ile Test Etme {#testing-with-docker}

`dockerManager` paketin adlandırılmış SSH-konteyner fikstürlerini yönetir; genel amaçlı bir `DockerTestContainer` yapıcısı değildir. Uygulama konteynerleri için normal Xec Docker API'sini çağırın ve testinizin oluşturduğu kaynakların sahipliğini doğrudan üstlenin.

Devre dışı bırakılmış bir test paketi veya kullanılamayan Docker, `describeSSH` tarafından atlanabilir. Çalıştırıcının atlama sayılarını kontrol edin: atlanan bir entegrasyon testi çalışan bir aktarım katmanının kanıtı değildir. `SKIP_SSH_DOCKER_TESTS=true` bu fikstürleri açıkça devre dışı bırakır. Varsayılan olarak yeniden kullanım için tutulurlar; `STOP_CONTAINERS_AFTER_TESTS=true` bu yönetici tarafından başlatılan fikstürlerin temizlenmesini ister.

## Test Yardımcı Programları {#test-utilities}

### Yapılandırma Yardımcıları {#configuration-helpers}

Uygulama fikstürleri için genel `Configuration` türünü kullanın. Gerçek CLI'ı çalıştırırken özel bir `.xec/config.yaml` yazın ve çalışma dizinini bu özel projeye ayarlayın. Fikstür temizliğini bir geliştiricinin etkin projesine yönlendirmeyin.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Sahte Hedefler {#mock-targets}

Yürütme ilkesi testleri için genel Core sahte bağdaştırıcısını (mock adapter), aktarım davranışı içinse gerçek izole hedefleri tercih edin. Bir sahte bağdaştırıcı, SSH ana bilgisayar anahtarı doğrulamasını, uzak iptali veya gerçek dosyaların korunmasını kanıtlayamaz.

### Çıktı Yakalama {#output-capture}

CLI sınırında bir alt sürecin stdout/stderr çıktısını yakalayın. Bu örnek, test projesinde kurulu CLI'ı çözümler ve yalnızca yerel bir ifade çalıştırır:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Hata Testi {#error-testing}

### Hata Koşullarını Test Etme {#testing-error-conditions}

Hem reddedilmeyi (rejection) hem de nedenini doğrulayın. Kasıtlı olarak bir `ExecutionResult` döndüren başarısızlıklar için `exitCode`, `stderr` ve `cause` alanlarını inceleyin. `.nothrow()` komutun başarılı olduğu anlamına gelmez.

### Çıkış Kodu Doğrulaması {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Bayrak Testi {#flag-testing}

### Komut Bayraklarını Test Etme {#testing-command-flags}

Genel komutu kabul edilen, eksik ve geçersiz argümanlarla çalıştırın. `--help` çıktısının kayıtlı seçenekleri açıkladığını kontrol edin. `--dry-run` için uygulamanın amaçlanan yan etkisinin gerçekleşmediğini doğrulayın; yalnızca bir plan yazdırmak, kuru çalıştırmanın kanıtı değildir.

## Performans Testi {#performance-testing}

### Komut Performansını Test Etme {#testing-command-performance}

Tekrarlanan yürütmeleri izole bir kıyaslama testinde `performance.now()` ile ölçün. Eşzamanlı çalışan bir birim test paketinde katı duvar saati (wall-clock) eşiklerinden kaçının.

### Bellek Kullanımı Testi {#memory-usage-testing}

Belleği sürekli bir iş yükü boyunca izleyin ve tutulan kaynakları karşılaştırmadan önce temizliğin tamamlanmasını bekleyin (`await`). Tek bir `process.memoryUsage()` farkı bellek sızıntısını kanıtlamaz.

## Test Kapsamı {#test-coverage}

### Kapsam Gereksinimleri {#coverage-requirements}

Başarıyı, reddedilen girdiyi, komut başarısızlığını ve iptali kapsayın. Aktarım testleri ayrıca kesin hedef seçimini, akış tamamlanmasını ve sahip olunan kaynakların temizliğini de gerektirir.

### Kapsam Raporları {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Kapsam Yapılandırması {#coverage-configuration}

Kurulu Vitest sürümünüzle uyumlu bir kapsam sağlayıcısı sürümü kullanın. Birim test kapsamını gerçek SSH, Docker veya Kubernetes davranışına ilişkin kanıtlardan ayrı tutun.

## En İyi Uygulamalar {#best-practices}

### Test Organizasyonu {#test-organization}

Fikstürleri her test çalıştırmasına özel tutun ve tüm süreç sahiplerinin sonlanmayı beklemesini (`await`) sağlayın. Yalnızca dahili kodu çağırmak yerine standart genel yolu en az bir kez test edin.

### Test Verileri {#test-data}

Sentetik kimlik bilgileri ve küçük fikstürler kullanın. Bir temizleme testinde asla üretim veritabanlarını, gizli anahtarları veya konteyner adlarını yeniden kullanmayın.

### Asenkron Test Etme {#async-testing}

Her işlemi ve temizleme promise'ini `await` ile bekleyin. Akışlara ve uzun süreli süreçlere reddedilme (rejection) işleyicilerini ilgisiz bir işlem bittikten sonra değil, hemen ekleyin.

## Yaygın Test Desenleri {#common-testing-patterns}

### Parametreli Testler {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Anlık Görüntü Testi {#snapshot-testing}

Kullanıcıya görünen kararlı planların veya yardım metinlerinin anlık görüntüsünü (snapshot) alın. Rastgele kimlikleri, zaman damgalarını ve gizli verileri hariç tutun; önemli durum ve hedef alanlarını doğrudan doğrulayın.

### Casus ve Sahte Nesne Desenleri {#spy-and-mock-patterns}

Her testten sonra Vitest casuslarını (spy) geri yükleyin. Entegrasyon sınırınızı doğrulamak için sahte nesneler kullanın, ardından bunun arkasındaki davranış için gerçek bir CLI veya aktarım testi bulundurun.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

- Tanımsız `describe` veya `it`: Bunları test dosyasında `vitest` paketinden içe aktarın.
- Eksik fikstür: Docker kullanılabilirliğini ve çalıştırıcının atlama nedenini inceleyin.
- Askıda kalan paket: Bekletilmemiş (`unawaited`) akışları, alt süreçleri ve temizleme promise'lerini inceleyin.
- `@xec-sh/testing` bir çalıştırıcı dışında içe aktarıldı: Dosyayı Vitest ile çalıştırın.

### Hata Ayıklama Stratejileri {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## İlgili Konular {#related-topics}

- [Komut Oluşturma](./creating-commands.md)
- [Komut Yapısı](./command-structure.md)
- [CLI Referansı](../cli-reference.md)
