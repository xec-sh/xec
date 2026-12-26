---
sidebar_position: 4
title: "Tunelowanie SSH"
description: "Lokalne i odwrotne przekierowywanie portów SSH"
slug: "/pl/docs/targets/ssh/tunneling"
locale: "pl"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Tunelowanie SSH {#ssh-tunneling}

## Przegląd {#overview}

Kontekst SSH udostępnia dwa typy tuneli: przekierowanie lokalne (`ssh -L`) oraz przekierowanie odwrotne (`ssh -R`), oba należące do `@xec-sh/ssh` i wystawione przez adapter Core w nadchodzącym wydaniu 0.13. Nie ma przekierowania dynamicznego/SOCKS ani wbudowanego łańcuchowania przez hosta przesiadkowego (jump-host) — żadna z tych funkcji nie istnieje nigdzie w adapterze.

Przykłady wymagają działającego agenta SSH z odpowiednim kluczem oraz zweryfikowanego wpisu w `known_hosts`; brak agenta nie stanowi niejawnego uwierzytelniania. Obie metody nawiązują połączenie wtedy, gdy jest potrzebne. Oba rodzaje przekierowania wiążą się bezpośrednio z celem kontekstu SSH, także wtedy, gdy różne cele otwierają tunele współbieżnie; żadne polecenie przygotowawcze nie jest wymagane.

## Przekierowanie lokalne {#local-forwarding}

Przekierowuje port lokalny do miejsca docelowego osiągalnego ze zdalnego hosta:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` odzwierciedla bieżący stan. Tunel nasłuchuje już w momencie rozwiązania `tunnel()`. Dawna pusta metoda `open()` została usunięta w wersji 0.13; otwórz nowy tunel, aby utworzyć kolejny nasłuch.

Jednocześnie może być otwartych wiele tuneli, w tym kilka przez tego samego hosta:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Cykl życia i odzyskiwanie {#lifetime-and-recovery}

Każdy tunel lokalny lub odwrotny utrzymuje dzierżawę na swoim połączeniu SSH z puli aż do zamknięcia. Czyszczenie bezczynnych połączeń oraz połączeń po maksymalnym czasie życia nie może usunąć tego połączenia, dopóki tunel jest otwarty. `connectionPool.maxLifetime` wynosi domyślnie jedną godzinę; ustaw `0`, aby wyłączyć rotację ze względu na wiek. Rotacja ma zastosowanie, gdy połączenie nie jest już używane.

`await tunnel.close()` jest idempotentne. Przestaje akceptować klientów, anuluje oczekujące żądania przekierowania i niszczy istniejące przekierowane gniazda; nie czeka na to, aż półotwarty klient wyśle własny pakiet FIN. Zamykaj tunel jawnie podczas jego porzucania. Obietnica `closed` rozwiązuje się również w razie awarii bazowego transportu SSH, a `isOpen` zmienia wartość na `false`:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

Otwieranie każdego przekierowanego kanału ma 15-sekundowy limit czasu. Niskopoziomowe API `SSHClient.forwardOut` akceptuje opcjonalny argument `{ timeoutMs, signal }`; anulowanie, przekroczenie limitu czasu lub zamknięcie transportu odrzuca żądanie i zwalnia dowolny kanał zwrócony po anulowaniu. Zamknięty tunel nie jest po cichu tworzony na nowo: jego wywołujący jest właścicielem polityki ponownego łączenia i wycofywania oraz decyduje, które operacje można bezpiecznie ponowić.

## Przekierowanie odwrotne {#reverse-forwarding}

Udostępnia lokalną usługę ze zdalnego hosta:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` przyjmuje domyślnie `127.0.0.1`, a nie `0.0.0.0` — zdalny nasłuch działa wyłącznie na pętli zwrotnej, chyba że jawnie powiążesz go szerzej. Wystawienie lokalnej usługi na całą sieć zdalną wymaga świadomego wyboru, nie jest ustawieniem domyślnym.

Tunele odwrotne są powiązane z celem swojego kontekstu SSH. Identyczne zdalne porty na różnych serwerach pozostają osobnymi zasobami, nawet gdy są otwierane współbieżnie. Żadne polecenie nie musi zostać uruchomione wcześniej. Tunel odwrotny posiada wyłączną dzierżawę połączenia, więc niepewna globalna alokacja nie może unieważnić transportu innego polecenia. Udostępnia właściwość `closed`, podobnie jak przekierowanie lokalne.

W przypadku przekierowania odwrotnego `close()` rozwiązuje się po tym, jak serwer potwierdzi usunięcie nasłuchu. Niszczy również lokalne gniazda mostkujące. Brak potwierdzenia pozostawia `isOpen` ustawione na `true` i zatrzymuje dzierżawę połączenia; ponów wywołanie na tym samym uchwycie. Zamknięcie bez odpowiedzi po 15 sekundach kończy się odrzuceniem z błędem `ETIMEDOUT`, ponieważ wynik nie jest potwierdzony. Późne pomyślne potwierdzenie nadal kończy `closed`. Utrata transportu SSH zwalnia lokalne zasoby i rozwiązuje `closed`; jest to dowód na to, że lokalny tunel jest bezużyteczny, a nie dowód na to, kiedy rozłączony serwer zauważył utratę połączenia. Xec nigdy nie wznawia po cichu zdalnego nasłuchu.

Niskopoziomowe zdalne przekierowania TCP oraz Unix (`SSHClient.forwardIn` i `forwardInStreamLocal`) stosują ten sam kontrakt `dispose()`/`closed`. Zamknięcie przekierowania lokalnego jest potwierdzane przez zamknięcie jego lokalnego nasłuchu; nieudane zamknięcie w podobny sposób utrzymuje dzierżawę aż do pomyślnego ponowienia lub zamknięcia transportu.

## Powiązana dokumentacja {#related-documentation}

- [Przegląd SSH](./overview.md) — podstawy i wykonywanie poleceń
- [Konfiguracja połączenia](./connection-config.md) — pulowane połączenie, przez które działają tunele
- [Uwierzytelnianie](./authentication.md) — łączenie z hostem, przez który przechodzi tunel
