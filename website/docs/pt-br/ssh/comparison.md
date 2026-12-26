---
title: "Comparação com ssh2"
description: "Uma comparação baseada em evidências entre @xec-sh/ssh e ssh2 1.17.0, incluindo correções de segurança, mudanças de API e limites intencionais."
slug: "/pt-br/docs/ssh/comparison"
locale: "pt-br"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Comparação com ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` deriva sua implementação privada de protocolo wire de
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0).
Ele combina essa linhagem de protocolo com os mecanismos de conexão, confiança, streaming e
propriedade mantidos anteriormente dentro do Xec Core. O cliente de alto nível também
preserva a atribuição MIT da sua [linhagem do node-ssh](https://github.com/steelbrain/node-ssh).

A comparação abaixo refere-se a essa versão upstream fixada e ao código-fonte em desenvolvimento
0.13.0 do Xec. Ela não afirma que o upstream esteja abandonado, que todo commit
upstream posterior tenha os mesmos defeitos, ou que o Xec seja um substituto direto.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
registra o código-fonte e a linhagem de patches revisados; avisos upstream permanecem no pacote.

## Diferenças arquiteturais {#architectural-differences}

| Aspecto | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Escopo | Cliente, servidor e agentes auxiliares | Conexões de cliente, canais, SFTP, pooling e encaminhamento |
| API Pública | API de transporte por eventos/callbacks; declarações TypeScript externas | ESM, contratos TypeScript próprios, operações com Promise e streams tipados |
| Confiança de host | O chamador fornece a política de verificação | `known_hosts` estrito por padrão; pin explícito ou verificador personalizado |
| Conexões | O chamador gerencia reutilização e descarte | Concessões (leases), reservas de capacidade, confiança atual e identidade de chave |
| Efeitos remotos | A aplicação interpreta eventos de transporte | Resultados desconhecidos explícitos; sem repetição automática de comandos |
| Distribuição criptográfica | Bindings nativos opcionais e caminhos em JavaScript | Criptografia do runtime; derivação de chaves OpenSSH própria; sem addon nem compilação na instalação |
| Algoritmos | Inclui algoritmos de compatibilidade e compressão | Política restrita com verificação de capacidades; consulte [negociação](./security.md#negotiation) |
| Integração | Consumidores constroem sua própria camada de propriedade | O Core delega a mecânica SSH para o mesmo pacote independente |

O upstream já fornece multiplexação SSH real, PTYs, SFTP, encaminhamento e
contrapressão (backpressure). Esses recursos são herdados e adaptados, não invenções deste
fork. A mudança está na propriedade, política suportada, contrato público e
qualificação. Consulte a [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) do upstream
e sua [implementação criptográfica](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Correções concretas e verificações {#concrete-fixes-and-checks}

Os casos a seguir possuem oráculos de regressão específicos. Um relato upstream serve de
contexto; uma verificação aprovada deve exercitar a implementação real do candidato.

| Limite | Falha sendo corrigida | Comportamento exigido |
| --- | --- | --- |
| Abertura de canal | Tamanho de pacote zero pode impedir o progresso de envio ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Rejeitar os parâmetros inválidos de canal do par |
| Crédito de recepção | Dados em excesso podem tornar uma janela negativa ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Recusar bytes excedentes antes da entrega; preservar crédito válido |
| Crédito de envio | Ajuste de janela pode causar overflow no intervalo do protocolo | Rejeitar overflow; não inflar crédito utilizável |
| Escritas estacionadas | Fechar um canal pode deixar um escritor na fila sem resolução ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Liquidar escritas próprias no fechamento terminal |
| Criptografia de pacotes | Escritas aninhadas podem reutilizar estado mutável de nonce ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Reservar estado de nonce/contador antes dos callbacks |
| Fechamento SFTP | Fechamento iniciado pelo servidor pode não receber confirmação ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Responder uma vez e liquidar operações pendentes |
| Streams SFTP | OPEN/CLOSE pendentes e cancelamento podem deixar handles sem resolução | Preservar confirmação e propriedade da limpeza |
| Confiança de host | Decisões em cache, entradas revogadas e condições de corrida no primeiro uso | Observar revogação atual; serializar e confirmar escritas de primeiro uso |
| Padrões de host | Expressões regulares com backtracking podem monopolizar a CPU | Correspondência limitada com curingas |
| Decodificação de chaves | Texto no formato PEM pode ser confundido com uma chave válida | Decodificar e validar o material real da chave |
| Assinatura de agente | Frames superdimensionados ou algoritmos retornados incompatíveis | Limitar entrada e validar o contrato da assinatura |
| Despacho | Conclusão perdida pode ser confundida com falha segura | Relatar resultado desconhecido e proibir repetição cega |

Nem todas as linhas representam defeitos do upstream. Confiança de host, concessões de conexão,
acesso a arquivos de chave e classificação de resultados também corrigem ou consolidam o antigo
wrapper do Xec. Essa distinção importa ao avaliar tanto a proveniência quanto o impacto.

## Mudanças intencionais de compatibilidade {#intentional-compatibility-changes}

O pacote não possui `Server`, `HTTPAgent`, `HTTPSAgent`, ponte Pageant nem
ponte Cygwin públicos. Ele não mantém ramos antigos de compatibilidade do Node, PuTTY PPK,
assinaturas SHA1, DSA, CBC/RC4 ou compressão. Não há caminho de importação público para
o motor de protocolo wire.

Alguns arquivos privados de protocolo do upstream permanecem em JavaScript; as declarações
públicas da API são mantidas em TypeScript. O pacote não é descrito como uma reescrita
completa em TypeScript. Ele não tem dependências externas de runtime do npm. Assinaturas
IEEE-P1363 nativas removem a dependência ASN.1; a implementação restrita e atribuída de
bcrypt do OpenSSH usa SHA512 nativo em vez de TweetNaCl. O código herdado permanece
documentado nos arquivos de licença e proveniência.

Um servidor que exija um algoritmo removido falha na negociação. Corrija a política
desse servidor ou selecione outro cliente explicitamente aprovado; não há fallback
silencioso de compatibilidade.

## Migrando uma aplicação {#migrating-an-application}

| Uso anterior | API atual |
| --- | --- |
| `new ssh2.Client()` e callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` do Xec em `@xec-sh/core/ssh` | `SSHClient` de `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| `cwd` de baixo nível ou concatenação de argv | `$.ssh(target).cd(path)` do Core e tagged templates |
| Handle de transporte bruto | Métodos tipados de canal/subsistema/encaminhamento |
| Mapa de conexões por aplicação | `SSHConnectionPool` e concessões explícitas |
| Patch pnpm apenas na raiz | Código-fonte próprio e o arquivo SSH publicado normalmente |
| Sucesso inferido após desconexão | Inspecionar o resultado, reconciliar o estado remoto e só então decidir |

Verificadores personalizados de host recebem bytes brutos da chave e retornam um booleano ou Promise.
Seleção de hash e sobrecargas de callback de transporte foram removidas. Não porte
`hostVerifier: () => true` por conveniência: provisione `known_hosts` ou um
pin verificado de forma independente.

Nenhuma superioridade de vazão ou inicialização é afirmada sem medições
comparáveis. Menos camadas de propriedade e nenhuma compilação nativa na instalação são
mudanças estruturais; a latência real depende do runtime, do servidor e da carga de trabalho.

## Limites de verificação {#verification-boundaries}

O código-fonte inclui testes nativos de criptografia/chaves/agente/protocolo, uma fixture
independente de servidor ssh2, regressões de conexão e cancelamento e um gate de
consumidor empacotado. Este último deve instalar os arquivos exatos de Core e SSH sendo
lançados, em vez de reempacotar uma variante não qualificada.

Verificações de interoperabilidade de runtime e testes no código-fonte não substituem o CI
Linux/Windows nem a aceitação de artefatos instalados. Um gate de release bem-sucedido
qualifica exatamente aqueles bytes e cenários, não todos os pares possíveis ou uma frota de produção.

## Veja também {#see-also}

- [Biblioteca SSH](./overview.md)
- [Confiança e criptografia](./security.md)
- [Canais e arquivos](./channels-and-files.md)
- [Releases verificados](../ops/release.md)
