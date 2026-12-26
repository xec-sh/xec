---
title: "Segurança e privacidade"
description: "Responsabilidade do Xec pela execução, dados, dependências e tratamento de falhas."
slug: "/pt-br/docs/introduction/security-and-privacy"
locale: "pt-br"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Segurança e privacidade {#security-and-privacy}

O Xec foi criado para engenheiros e agentes que operam sistemas em que um alvo
errado, uma credencial vazada ou uma retentativa ambígua podem gerar
consequências reais. Segurança e privacidade fazem parte do seu contrato de
execução, da arquitetura de pacotes e do processo de release.

O Xec é responsável pelo seu próprio código, pelos artefatos distribuídos e pelo
seu comportamento. Isso inclui os destinos de rede que seleciona, o código que
carrega, os dados que grava ou emite, a autoridade que exerce e os resultados que
relata. Chamar um programa externo não justifica perder o resultado ou
representar seus efeitos de maneira incorreta.

## Controle sobre execução e dados {#control-over-execution-and-data}

| Fronteira | Responsabilidade do Xec |
| --- | --- |
| Alvos | Executar no adaptador e alvo selecionados; nunca substituir por execução local após uma falha remota. |
| Identidade de host | Verificar hosts SSH por padrão e expor identidades alteradas ou desconhecidas. |
| Carregamento de módulos | Manter a resolução local apenas local. O Xec 0.13.0 verifica grafos de dependências remotas antes da execução e preserva pinos de confiança imutáveis sob escritores concorrentes. |
| Operações de rede | Tornar explicitamente definidos na operação invocada os alvos remotos, origens de módulos, registries e destinos de release. |
| Credenciais | Manter a ocultação em diagnósticos separada dos payloads da aplicação; preservar o payload exato onde a API o promete. |
| Resultados | Distinguir resultados concluídos de confirmações perdidas, limpeza que falhou e efeitos remotos desconhecidos. |
| Releases | Publicar os bytes do arquivo aceito; retomar uma publicação não deve reconstruí-los. |

O código-fonte não possui coletor de telemetria operado pelo Xec nem serviço
automático de envio de métricas de uso. Os eventos do motor são ganchos
voltados à aplicação: assinantes, scripts, plugins e ferramentas invocadas podem
transmitir dados e são executados com a autoridade do chamador. O site de
documentação e os próprios comandos do usuário possuem fronteiras distintas de
deploy e de dados.

## Dependências fazem parte do produto {#dependencies-are-part-of-the-product}

O objetivo arquitetural é **nenhuma dependência npm de terceiros em runtime nos
pacotes distribuídos do Xec**. Mover uma dependência para dentro de um bundle
não atende a esse objetivo. Ferramentas de desenvolvimento e qualificação são
rastreadas separadamente; elas não devem ser omitidas da revisão da cadeia de
suprimentos do release.

Esse objetivo ainda não está totalmente implementado. O código-fonte em
desenvolvimento ainda declara pacotes externos em runtime:

| Responsável | Pacotes externos de runtime restantes |
| --- | --- |
| Loader | Transformação de TypeScript/JavaScript |
| Ops | Parsing de ambiente, utilitários de sistema de arquivos, globbing, YAML, versões semânticas e validação de esquema |
| CLI | Parsing de comandos, utilitários de sistema de arquivos, globbing, YAML e validação de esquema |

O Kit e o SSH agora não têm dependências externas de runtime. O Kit é dono dos
seus controles de terminal; o SSH usa criptografia nativa e é dono da sua
decodificação delimitada de chaves OpenSSH. O Core depende do pacote próprio SSH.
O Testing também declara seu peer do executor de testes; ele não é um componente
de execução em produção. Os manifestos de pacotes e o grafo de dependências do
arquivo preparado são a fonte autoritativa. Esta tabela descreve áreas de
trabalho, não uma isenção nem uma afirmação de que a remoção de dependências já
esteja concluída.

Use primitivas de runtime onde elas entregarem o contrato necessário. Quando
uma implementação própria for necessária, preserve a procedência do código-fonte
e as licenças, restrinja seu escopo e qualifique suas fronteiras de falha. Apenas
copiar ou renomear uma biblioteca não estabelece qualidade de posse. Formatos
criptográficos devem permanecer interoperáveis e não devem adquirir algoritmos
de fallback mais fracos.

## Garantias para agentes e operadores {#agent-and-operator-guarantees}

Um comando gerado por um agente é uma entrada não confiável até que a aplicação
autorize a operação. Um valor tipado, um login SSH bem-sucedido ou uma instrução
de repositório não concede autoridade adicional. Restrinja o alvo, os
argumentos, os artefatos e as credenciais antes do envio.

Um prazo limite ou um socket desconectado não prova que uma gravação remota foi
desfeita. O Xec precisa preservar essa incerteza. Na versão publicada 0.13.0,
`.nothrow()` permite inspecionar um resultado real de comando concluído; ele não
fabrica um código de saída para falhas de transporte ou de posse. Reconcilie
efeitos incertos antes de decidir se uma retentativa é segura.

Scripts e plugins do Xec são executados com os privilégios do processo hospedeiro.
Eles não constituem uma fronteira de isolamento para código hostil. Implantações que
exijam confinamento devem fornecer uma conta, um contêiner ou uma política de
sistema operacional com a autoridade pretendida.

## Evidências e limites {#evidence-and-limits}

Uma garantia aplicável identifica seu escopo, padrão, comportamento em falha e
teste. Para o SSH, isso inclui testes contra pares hostis, mudanças de
confiança, parsing delimitado, cancelamento e verificações do par exato de
arquivos Core/SSH instalados. Afirmações publicadas devem descrever o release
qualificado, e não uma mudança de código ainda inacabada.

O runtime, o sistema operacional e os programas selecionados pelo operador estão
fora da implementação do Xec. Suas capacidades exigidas são pré-condições
explícitas. Dentro de sua própria fronteira, o Xec continua responsável por
validar essas capacidades e relatar falhas sem ocultá-las.

## Veja também {#see-also}

- [Práticas de segurança e tratamento de credenciais](../guides/advanced/security.md)
- [Confiança e criptografia SSH](../ssh/security.md)
- [SSH comparado com o ssh2](../ssh/comparison.md)
- [Integridade de módulos remotos](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Releases verificados](../ops/release.md)
