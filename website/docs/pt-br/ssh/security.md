---
title: "Confiança e criptografia SSH"
description: "Entenda autenticação de host, algoritmos nativos, decodificação limitada de chaves e os limites da limpeza local."
slug: "/pt-br/docs/ssh/security"
locale: "pt-br"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Confiança e criptografia SSH {#ssh-trust-and-cryptography}

A criptografia SSH só autentica um servidor quando sua chave é verificada contra
uma fonte confiável. O cliente usa verificação estrita de host por padrão; conectar-se
a um servidor desconhecido gera erro.

Esta página descreve a implementação publicada na versão 0.13.0. É um contrato
técnico e guia de revisão, não uma reivindicação de certificação de segurança
independente.

## Confiança de host {#host-trust}

| Política | Comportamento |
| --- | --- |
| `strict`, o padrão | Exige uma chave confiável correspondente existente |
| `accept-new` | Registra uma chave previamente desconhecida; recusa uma chave alterada ou revogada |
| `off` | Desabilita explicitamente a autenticação de host |
| `expectedHostFingerprint` | Exige um pin SHA256 verificado de forma independente |
| `hostVerifier` | Delega a decisão a um verificador booleano/Promise explícito |

Um pin e um verificador personalizado não podem ser combinados. Qualquer um deles
substitui a decisão de `known_hosts` para aquela conexão; ele também não consulta
esse arquivo para revogação. Um verificador personalizado deve retornar exatamente
`true` para aceitar a chave. Trate `accept-new` como confiança no primeiro uso,
não como verificação independente. Nem uma conexão bem-sucedida nem
`SSHClient.probeHostKey` estabelece a autenticidade de uma impressão digital observada.
`off` é apropriado apenas para um fixture descartável intencionalmente não autenticado.

O arquivo de confiança padrão é `~/.ssh/known_hosts`; defina `knownHostsPath` para
usar um arquivo mantido pela aplicação. Entradas OpenSSH em texto simples e com hash,
padrões de hostname, negação e entradas `@revoked` são reconhecidos. A revogação
prevalece sobre uma entrada de permissão correspondente. Hostnames DNS são comparados
sem distinção entre maiúsculas e minúsculas. Certificados de host e `@cert-authority`
não são confiados implicitamente.

Cada verificação lê o arquivo atual. Um pool revalida uma conexão antes de uma nova
concessão. Alterar a confiança não encerra remotamente operações existentes; a
aplicação deve decidir como aposentar sessões já ativas.

### Gravações no primeiro uso {#first-use-writes}

Um gravador `accept-new` detém `<knownHostsPath>.xec-lock`, relê o arquivo de
confiança, anexa sua decisão e sincroniza o arquivo. Outros verificadores recusam
confiança enquanto essa atualização estiver ativa ou não resolvida. Um resultado
perdido de gravação, sincronização ou fechamento mantém o lock e reporta
`EHOSTKEYSTORE`; nenhuma heurística de TTL ou PID o toma.

Preserve o arquivo não resolvido e o lock como evidência. Uma rota segura de
recuperação é preparar um arquivo de confiança separado com chaves verificadas de
forma independente e selecioná-lo explicitamente com `knownHostsPath`. Reutilizar o
arquivo original exige estabelecer que seu gravador parou e reconciliar a entrada
incerta antes de liberar aquele lock exato. A biblioteca não possui API automática
de desbloqueio ou reconciliação. Outro software que grave no mesmo arquivo deve ser
coordenado separadamente; o lock do Xec não é uma transação em todo o sistema de arquivos.

## Chaves e assinatura {#keys-and-signing}

Chaves privadas são decodificadas, não aceitas apenas porque seu texto se parece com
PEM. O parsing assimétrico, assinatura e verificação PEM usam criptografia nativa
`KeyObject`. Entradas públicas aceitam PEM não criptografado, contêineres de chave
privada OpenSSH, linhas de chave pública OpenSSH e blobs binários de chave pública
SSH; entrada DER arbitrária não é um formato de chave suportado. Contêineres OpenSSH
têm comprimentos de campo limitados e uma única chave privada; suas partes pública e
privada devem concordar.

PKCS8 criptografado e PEM criptografado legado são rejeitados antes do parsing
nativo de chaves: seu trabalho de KDF embutido não é limitado pela API de runtime.
Use um contêiner OpenSSH criptografado dentro dos limites abaixo, ou um agente SSH
que seja responsável pelo desbloqueio da chave. PEM aceita um envelope correspondente
de chave pública/privada e nunca encaminha uma senha secreta para o parsing nativo.
Rotular novamente dados criptografados não habilita a descriptografia nativa. A mesma
política se aplica a validação, arquivos de chave e autenticação, incluindo
manipuladores de autenticação personalizados.

As chaves suportadas são Ed25519, RSA com 2048–8192 bits e ECDSA P-256/P-384/P-521.
A entrada de chave é limitada a 1 MiB. Contêineres OpenSSH criptografados limitam
adicionalmente senhas secretas, salt e trabalho de bcrypt: 1024 bytes, 16–64 bytes
e no máximo 64 rodadas, respectivamente. Chaves fora desses limites falham
explicitamente. A derivação de chave bcrypt do OpenSSH usa uma implementação própria
e atribuída com SHA512 nativo e vetores de teste publicados: a criptografia nativa de
runtime não expõe essa primitiva de contêiner. Nenhum pacote criptográfico externo ou
implementação JavaScript de SHA é carregado.

A assinatura e verificação ECDSA usam assinaturas IEEE-P1363 nativas. Os métodos
`sign`/`verify` de uma chave analisada usam largura fixa `r || s`: 64, 96 ou 132
bytes para P-256, P-384 ou P-521. O protocolo converte isso uma vez de/para inteiros
SSH canônicos. As respostas do agente usam o formato de fio SSH declarado; o cliente
não adivinha o formato a partir do primeiro byte da assinatura.

Soquetes de agente e o contrato tipado `SSHAgent` suportam assinatura externa. O
cliente de soquete integrado limita quadros a 1 MiB, identidades a 256 e cada
requisição de soquete a dez segundos; o algoritmo de assinatura retornado deve
corresponder à requisição. `SSHAgent` é uma interface de callback implementada pela
aplicação, não um construtor público. Signatários personalizados mantêm seus callbacks
e política de hash solicitada; o encaminhamento de agente exige adicionalmente sua
implementação opcional de `getStream`. Pontes Pageant/Cygwin e parsing de PuTTY PPK
não fazem parte deste cliente. Uma verificação de modo POSIX no Windows não pode
provar segurança de ACL; `checkKeyFilePermissions` relata essa limitação.

## Negociação {#negotiation}

| Camada | Política |
| --- | --- |
| Troca de chaves | Curve25519-SHA256; ECDH P-256/P-384/P-521; DH fixo group14-SHA256/group16-SHA512 quando disponível |
| Assinaturas de host | Ed25519, ECDSA e RSA-SHA256/SHA512 |
| Criptografia de pacotes | AES-128-GCM e AES-256-GCM |
| Criptografia opcional de pacotes | OpenSSH ChaCha20-Poly1305 somente após verificação de capacidade nativa e resposta conhecida |
| Compressão | `none` |

O cliente não oferece assinaturas SHA1, DSA, CBC, RC4, AES-CTR negociado ou
compressão zlib. AES-CTR ainda pode ser usado para decodificar um contêiner de chave
criptografado; ele não é oferecido como cifra de transporte. Entradas OpenSSH
`known_hosts` com hash usam seu formato especificado HMAC-SHA1 para consulta local de
hostname, não como assinatura de rede.

OpenSSH ChaCha20-Poly1305 possui regras de enquadramento e nonce diferentes de IETF
ChaCha20-Poly1305. A implementação requer ChaCha20 e Poly1305 nativos brutos; ela não
substitui pela API IETF AEAD nem por um fallback criptográfico em JavaScript. A
disponibilidade, portanto, varia conforme o runtime. AES-GCM continua sendo o caminho
comum.

Os pacotes são autenticados antes da entrega. Os contadores são reservados antes que
callbacks possam causar gravações aninhadas. Janelas de recebimento, tamanhos de
pacote de canal e filas de rekey são limitados. O cliente realiza rekeying baseado em
tempo de vida e encerra um rekey não confirmado dentro do seu prazo.

## Escopo das garantias {#scope-of-the-guarantees}

A criptografia não torna a saída remota confiável nem autoriza seu uso como comando,
caminho ou decisão de implantação. Aplique a autorização na aplicação consumidora.
Confirmações SFTP não fornecem uma transação multiarquivo. A perda de transporte não
prova que um comando ou gravação foi revertido.

Regressões nativas de protocolo e testes com pares independentes exercitam os
caminhos suportados. Eles não provam que todo par, provedor FIPS, sistema
operacional ou entrada hostil seja seguro. A [comparação](./comparison.md) separa
funcionalidades herdadas, novas políticas, compatibilidade removida e verificações
concretas de regressão.

## Veja também {#see-also}

- [Conexões e falhas](./connections.md)
- [Comparação com ssh2](./comparison.md)
- [Criptografia do Node.js](https://nodejs.org/api/crypto.html)
- [Extensões de protocolo OpenSSH](https://www.openssh.com/specs.html)
