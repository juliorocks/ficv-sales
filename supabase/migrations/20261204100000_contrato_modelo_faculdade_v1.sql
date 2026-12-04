-- Modelo de contrato da Faculdade, versão 1, como RASCUNHO (publicado_em nulo) até o jurídico aprovar.
-- Texto gerado de src/contrato/faculdade_v1*.txt. Enquanto for rascunho esta migration pode ser regerada (atualiza o corpo);
-- depois de publicado o modelo é imutável (gatilho) e qualquer mudança vira a versão 2.
INSERT INTO public.contrato_modelos (empresa, codigo, versao, titulo, corpo, anexos, hash)
VALUES ('faculdade', 'prestacao-servicos-educacionais', 1, 'Contrato de Prestação de Serviços Educacionais',
$ct$# CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS

Em comum acordo, de um lado, FACULDADE INTERNACIONAL CIDADE VIVA - FICV, nome fantasia da FUNDAÇÃO CIDADE VIVA, inscrita no CNPJ sob nº 09.491.298/0003-16, Registrada no e-MEC sob o número 201507003, devidamente autorizada pelas PORTARIAS Nº 35 DE 18 DE JANEIRO DE 2018 e Nº 555 DE 18 DE JUNHO DE 2020, com sede na Rua Professora Luzia Simões Bartolini, nº 50, sala 201, Aeroclube, João Pessoa/PB, CEP: 58036630, neste ato representado por VICTOR GRISI PAES, gerente, inscrito no CPF sob nº 077.452.614-90, doravante denominada simplesmente FICV/CONTRATADA, e de outro o ALUNO/CONTRATANTE e RESPONSÁVEL FINANCEIRO, doravante, em conjunto, denominados CONTRATANTES, ambos abaixo identificados, têm justo e contratado o que se segue:

## ALUNO

| Nome | {{aluno_nome}}
| Turma/Curso | {{turma}}
| Semestre Letivo | {{semestre_letivo}}
| Matrícula | {{matricula_numero}}
| CPF | {{aluno_cpf}}
| Endereço | {{aluno_endereco}}
| Telefone | {{aluno_telefone}}
| E-Mail | {{aluno_email}}
| Curso | {{curso}}
| Turno | {{turno}}
| Modalidade | {{modalidade}}
| Carga horária total | {{carga_horaria}}
| Período letivo | {{periodo_letivo}}

## RESPONSÁVEL FINANCEIRO

{{#se resp_proprio}}
O próprio ALUNO, que assume também a condição de RESPONSÁVEL FINANCEIRO.
{{/se}}
| Nome | {{resp_nome}}
| CPF | {{resp_cpf}}
| Endereço | {{resp_endereco}}
| Telefone | {{resp_telefone}}
| E-Mail | {{resp_email}}

CLÁUSULA 1ª. A Faculdade Internacional Cidade Viva, é uma instituição privada de ensino confessional, autorizada e credenciada pelo MEC, conforme art 20, inciso III da Lei 9394/1996 (Lei de Diretrizes e Bases da Educação Nacional), Registro no e-MEC 201507003, devidamente autorizada pelas PORTARIAS Nº 35 DE 18 DE JANEIRO DE 2018 e Nº 555 DE 18 DE JUNHO DE 2020, cuja confissão de fé e prática é baseada na Confissão de Fé Batista de Londres de 1689, Declaração de Fé da Convenção Batista Brasileira e no Pacto de Lausanne de 1974.

CLÁUSULA 2ª. A FICV obriga-se, por meio do presente instrumento, a prestar ao ALUNO os serviços educacionais correspondentes ao curso e à modalidade supra identificados, durante o período contratado, mediante a ministração de aulas e demais atividades acadêmicas previstas no respectivo projeto pedagógico e plano de ensino, observados o regimento interno da FICV e os calendários institucionais:

PARÁGRAFO PRIMEIRO. Os serviços educacionais contratados compreendem as atividades necessárias ao cumprimento do programa de ensino devidamente aprovado e autorizado pelo Ministério da Educação (MEC), destinadas à formação superior no curso indicado no caput, e serão prestados coletivamente à turma na qual o ALUNO estiver matriculado, não abrangendo atividades facultativas, opcionais ou oferecidas em caráter extracurricular ou mediante formação de grupos específicos, salvo quando expressamente contratadas.

PARÁGRAFO SEGUNDO. A prestação dos serviços educacionais será norteada pela filosofia cristã e pelos princípios e valores que fundamentam a proposta pedagógica da FICV, tendo como propósito contribuir para a formação integral do ALUNO. Nesse contexto, reconhece-se o educando como sujeito ativo de seu próprio desenvolvimento, incentivando-se o cultivo de valores culturais, éticos, sociais, religiosos e políticos, voltados à sua formação acadêmica e ao exercício consciente da cidadania.

PARÁGRAFO TERCEIRO. A Formação Cristã constitui um dos pilares institucionais da FICV, razão pela qual as atividades acadêmicas e as aulas ministradas, independentemente da disciplina, serão orientadas por uma cosmovisão cristã, em consonância com a identidade, os princípios e a proposta educacional da instituição.

PARÁGRAFO QUARTO. Em situações de força maior ou caso fortuito, incluindo, mas não se limitando a, pandemias, epidemias, surtos, endemias, crises sanitárias ou outros eventos devidamente comprovados que comprometam ou inviabilizem, total ou parcialmente, o funcionamento presencial regular da FICV, a instituição poderá adotar, temporária ou excepcionalmente, meios alternativos de ministração de conteúdo e realização das atividades acadêmicas, inclusive nas modalidades virtual ou telepresencial, mediante utilização de recursos tecnológicos disponíveis, com o objetivo de assegurar a continuidade da prestação dos serviços educacionais e minimizar eventuais prejuízos pedagógicos, observada a legislação aplicável e as diretrizes dos órgãos competentes.

PARÁGRAFO QUINTO. A FICV poderá promover alterações na grade curricular, na distribuição das disciplinas e na designação dos professores responsáveis pelas atividades acadêmicas, desde que justificadas por necessidades pedagógicas, administrativas ou institucionais, adequações à proposta pedagógica, exigências regulatórias ou demandas relacionadas à formação profissional e ao mercado de trabalho. Tais alterações deverão respeitar as diretrizes curriculares aplicáveis, a carga horária e os requisitos legais do curso, não podendo representar modificação substancial e injustificada do objeto contratado ou prejuízo aos direitos do ALUNO. Os CONTRATANTES declaram estar cientes de que alterações regularmente realizadas nos termos desta disposição, por si sós, não constituirão motivo para rescisão contratual ou ensejarão direito automático à indenização ou compensação.

PARÁGRAFO SEXTO. A FICV garantirá ao ALUNO acesso às instalações físicas e/ou aos ambientes virtuais de aprendizagem utilizados na modalidade contratada, em condições adequadas ao desenvolvimento das atividades acadêmicas, observadas as normas institucionais e as condições de funcionamento da instituição.

PARÁGRAFO SÉTIMO. Integram o presente contrato, como anexos, os seguintes documentos:

I. Regimento Interno da FICV;

II. Calendário acadêmico do período letivo;

III. Anexo I – Termo de Privacidade e Proteção de Dados Pessoais.

PARÁGRAFO OITAVO. Os casos omissos serão solucionados com fundamento no regimento acadêmico, na proposta pedagógica institucional e na legislação aplicável, observados os princípios da boa-fé objetiva, da transparência e do dever de informação, com a devida comunicação prévia ao ALUNO sempre que a situação assim exigir.

CLÁUSULA 3ª. A FICV assegura ao CONTRATANTE uma vaga no seu corpo discente a ser utilizada conforme a semestralidade matriculada, grau e turno supra identificados.

PARÁGRAFO PRIMEIRO. As aulas serão ministradas nas salas de aulas, locais, ou Ambientes Virtuais que a FICV indicar, tendo em vista a natureza dos conteúdos e as técnicas pedagógicas que se fizerem necessárias, a depender da modalidade de ensino do curso escolhido. A FICV reserva-se o direito de alterar os horários das aulas, conforme a necessidade de adequação da programação acadêmica, ficando o ALUNO ciente de que essas mudanças são necessárias para a melhor organização e funcionamento das atividades educacionais e que não constituirão motivo para rescisão contratual.

PARÁGRAFO SEGUNDO. É de exclusiva competência e responsabilidade da FICV a orientação técnica, pedagógica e confessional decorrente da prestação de serviços educacionais, não se excluindo parcerias com outras instituições.

PARÁGRAFO TERCEIRO. Não estão incluídos neste contrato os serviços especiais de reforço, 2ª chamada, dependência, adaptação, exames especiais, reciclagem, transporte FICV, as atividades de frequência facultativa para o aluno, projetos educacionais extracurriculares, bem como uniformes, refeições e material didático, que poderão ser objeto de ajuste a parte, os quais terão os valores comunicados por circular da direção da FICV, quando disponíveis os serviços aqui mencionados.

PARÁGRAFO QUARTO. Os valores da contraprestação das atividades extracurriculares serão fixados, a cada serviço, pela FICV e estas atividades não terão caráter obrigatório.

PARÁGRAFO QUINTO. Os bens materiais e imateriais oriundos das pesquisas e estudos realizados no âmbito de projetos de pesquisa e extensão fomentados pela FICV constituem propriedade intelectual desta.

PARÁGRAFO SEXTO. A responsabilidade da FICV pela segurança e integridade do(a) ALUNO limita-se às atividades acadêmicas e institucionais sob sua organização e responsabilidade, observadas as obrigações legais da Instituição. O(A) ALUNO(A) é responsável pela guarda e conservação de seus objetos pessoais, incluindo materiais didáticos, equipamentos eletrônicos e demais pertences, não respondendo a FICV por perdas, extravios ou danos, salvo quando decorrentes de ação ou omissão que lhe seja legalmente imputável.

{{#se pos}}
PARÁGRAFO SÉTIMO. Em caso de reprovação ou disciplina não-cursada nos cursos de pós-graduação, o aluno poderá solicitar a reposição das referidas disciplinas, estando sujeito à cobrança de uma taxa extra para tal finalidade. Os valores das taxas de reposição serão previamente informados pela Secretaria Acadêmica da FICV e poderão variar de acordo com a disciplina e a carga horária. O pagamento da taxa de reposição é condição indispensável para a matrícula nas disciplinas a serem cursadas.
{{/se}}

CLÁUSULA 4ª. Pelos serviços educacionais referidos neste contrato, o (a) RESPONSÁVEL FINANCEIRO pagará à FICV o valor global de R$ {{valor_total}} ({{valor_total_extenso}}), fixada na forma da legislação pertinente.

PARÁGRAFO PRIMEIRO. O valor referido no caput desta cláusula, será dividido em {{num_parcelas}} ({{num_parcelas_extenso}}) parcelas iguais e consecutivas no valor de R$ {{valor_parcela}} ({{valor_parcela_extenso}}), cada, sendo a 1ª delas paga no ato da matrícula e as mensalidades subsequentes até o dia {{dia_vencimento}} de cada mês.

{{#se pontualidade}}
PARÁGRAFO SEGUNDO. A FICV por mera e livre liberalidade concederá um desconto de pontualidade de {{pontualidade_pct}} sobre o valor da mensalidade do mês em exercício, caso a referida mensalidade venha a ser adimplida até a data do vencimento.
{{/se}}

{{#se cupom}}
PARÁGRAFO TERCEIRO. A bolsa ou desconto que porventura seja concedido através de voucher/cupom de desconto no percentual {{cupom_pct}}, no valor da mensalidade será mera liberalidade da FICV, sendo aplicável nos demais meses, caso a referida mensalidade venha a ser adimplida até a data do vencimento, não sendo extensíveis aos demais alunos, nem cumulativo ao desconto de pontualidade descrito no parágrafo anterior.
{{/se}}

PARÁGRAFO QUARTO. Ajustam as partes, desde logo e expressamente, que não terão validade a matrícula para o ano letivo de {{ano_letivo}} e este contrato, se verificada, após sua assinatura, o inadimplemento, por qualquer motivo, do valor da primeira mensalidade descrita no Parágrafo Primeiro desta Cláusula. Nesta hipótese, a contratação será nula de pleno direito, considerar-se-á rescindido o presente contrato, nos termos do art. 474 do Código Civil Brasileiro, não sendo efetivada a matrícula para o ano letivo {{ano_letivo}} do (a) ALUNO (A), podendo a FICV lançar mão de valores eventualmente entregues pelos CONTRATANTES, para fins de abatimento de débito apurado.

CLÁUSULA 5ª. Este contrato vigorará pelo semestre letivo indicado no ato de matrícula, com início em {{data_inicio}} e término em {{data_termino}}, sem prejuízo das atividades acadêmicas já iniciadas, sendo as obrigações decorrentes do presente contrato com início na data de sua assinatura.

PARÁGRAFO PRIMEIRO. A renovação para cada semestre não será presumida e dependerá de novo requerimento ou confirmação de matrícula pelos CONTRATANTES e da aceitação pela CONTRATADA, observados o calendário acadêmico, os requisitos de ingresso e as condições financeiras então informadas.

PARÁGRAFO SEGUNDO. O encerramento da vigência não extingue valores vencidos, deveres de confidencialidade, direitos de propriedade intelectual ou outras obrigações que, por sua natureza, devam subsistir.

CLÁUSULA 6ª. O ingresso e a manutenção da matrícula dependem do atendimento dos requisitos acadêmicos e administrativos previamente divulgados para o curso, da apresentação de documentos verdadeiros e completos e, quando aplicável, da comprovação de escolaridade, idade ou habilitação exigida.

PARÁGRAFO ÚNICO. A CONTRATADA divulgará os requisitos, os prazos e os documentos necessários antes da contratação ou da confirmação da matrícula. A falta de requisito essencial poderá impedir a efetivação ou continuidade da matrícula, mediante comunicação motivada e oportunidade razoável para saneamento quando cabível, sem prejuízo da restituição de valores na forma deste contrato e da legislação aplicável.

CLÁUSULA 7ª. A abertura de turma fica condicionada ao número mínimo de {{min_alunos}} ({{min_alunos_extenso}}) alunos matriculados, informado aos CONTRATANTES antes da contratação.

PARÁGRAFO PRIMEIRO. Se esse número não for atingido até {{prazo_min_alunos}}, a CONTRATADA comunicará o cancelamento da turma e oferecerá aos CONTRATANTES, à sua escolha: (i) transferência para outra turma ou modalidade equivalente, sem custo adicional e sujeita à sua concordância; ou (ii) restituição integral dos valores pagos em razão desta contratação, no prazo de {{prazo_restituicao}} ({{prazo_restituicao_extenso}}) dias, pelo mesmo meio de pagamento sempre que possível.

PARÁGRAFO SEGUNDO. A CONTRATADA não poderá substituir a restituição por crédito ou transferência sem a concordância dos CONTRATANTES.

CLÁUSULA 8ª. Os materiais eventualmente cedidos ao aluno em regime de comodato deverão ser devolvidos à FICV ao final de cada semestre letivo ou projeto. Em caso de não devolução dos materiais no prazo estipulado, a FICV se reserva o direito de cobrar do ALUNO o valor de mercado do material não devolvido, acrescido de eventuais taxas administrativas relacionadas ao processo de cobrança. O aluno reconhece que a não devolução dos materiais implica na responsabilidade de indenizar a FICV pelo valor correspondente, conforme avaliação de mercado.

CLÁUSULA 9ª. Qualquer importância recebida para reserva de vaga será parte da 1ª (primeira) parcela, de cujo valor será deduzido, quando da efetivação e pagamento da matrícula e assinatura do contrato.

CLÁUSULA 10ª. No caso de desistência da matrícula, abandono ou transferência após a celebração do contrato e antes do início do curso, será cobrada uma taxa de custo administrativo, a qual fica desde já estipulada em 30% (trinta por cento) do valor efetivamente pago. Iniciadas as aulas, esse percentual passará para 100% (cem por cento) do valor liquidado na matrícula.

PARÁGRAFO PRIMEIRO. Em caso de desistência ou transferência durante a realização do curso, por iniciativa própria do(a) ALUNO(A) ou por rescisão contratual, serão devidas as parcelas vencidas até o mês do efetivo desligamento.

PARÁGRAFO SEGUNDO. O cancelamento da matrícula é um processo irreversível, não sendo possível retornar à turma atual ou utilizar os valores pagos em uma nova matrícula.

PARÁGRAFO TERCEIRO. O não comparecimento do (a) ALUNO (A) aos atos acadêmicos ora contratados não exime o pagamento, tendo em vista a disponibilidade do serviço colocado ao(a) ALUNO(A).{{#se presencial}} Caso o(a) ALUNO(A) dos cursos presenciais deixe de frequentar injustificadamente às aulas por um período de 30 (trinta) dias consecutivos, será considerado como abandono, e sua matrícula será cancelada sem prévio aviso, obrigando-se o responsável financeiro a arcar com as mensalidades do período letivo até a data de efetivação do cancelamento de matrícula.{{/se}}

CLÁUSULA 11ª. Os valores estabelecidos na cláusula 4ª poderão ser revistos a cada semestre letivo, mediante análise da variação dos custos e das condições econômico-financeiras da FICV, observadas as alterações legislativas, normativas e mercadológicas que justifiquem eventual reajuste.

PARÁGRAFO PRIMEIRO. Havendo alteração dos valores, a FICV deverá disponibilizar aos CONTRATANTES, com antecedência mínima de 30 (trinta) dias do início do respectivo semestre letivo, uma planilha atualizada contendo os novos valores.

PARÁGRAFO SEGUNDO. Os novos valores serão aplicáveis a partir do semestre letivo subsequente à sua divulgação, não podendo ser aplicados retroativamente, devendo a Instituição assegurar a prévia ciência dos contratantes.

CLÁUSULA 12ª. Havendo atraso no pagamento de qualquer das parcelas descritas na cláusula 4ª, o(a) RESPONSÁVEL FINANCEIRO pagará, além do valor principal da mensalidade, devidamente atualizado pelo INPC-IBGE, contados da data do inadimplemento até o efetivo pagamento ou, na impossibilidade de aplicação de tal indexador, mediante a aplicação de índice que reflita a real desvalorização da moeda nacional, bem como uma multa de 2% (dois por cento) e juros moratórios de 1% (um por cento) ao mês.

PARÁGRAFO PRIMEIRO. Os CONTRATANTES serão responsáveis solidários pelo pagamento das despesas decorrentes da cobrança judicial ou extrajudicial do débito, inclusive honorários advocatícios, na base de 20% (vinte por cento) do valor total do débito cobrado.

PARÁGRAFO SEGUNDO. Os CONTRATANTES, solidariamente, tem ciência neste ato que, em caso de inadimplência das parcelas ou qualquer obrigação de pagamento decorrente desse contrato, por 10 (dez) dias consecutivos do seu respectivo vencimento, serão acionados os órgãos de proteção ao crédito, bem como poderá ser enviado uma Notificação Extrajudicial, via Cartório, Correio com AR ou Carta Registrada, a critério da FICV, informando-lhe acerca do débito, quando então após o prazo de 05 (cinco) dias do recebimento desta, persistindo a inadimplência, serão, imediatamente, tomados os procedimentos judiciais, independentemente de nova Notificação, sem prejuízo de inserção do nome do RESPONSÁVEL FINANCEIRO nos cadastros restritivos de proteção ao crédito a exemplo do SERASA, SPC e congêneres.

PARÁGRAFO TERCEIRO. Qualquer tolerância por parte da FICV será mera liberalidade, não constituindo novação.

PARÁGRAFO QUARTO. A FICV pode negar a matrícula do Aluno para o semestre letivo seguinte caso haja inadimplemento de quaisquer das parcelas do semestre anterior, ou caso o ALUNO não atinja as notas mínimas e a frequência mínima exigidas em cada matéria, conforme critérios acadêmicos do curso matriculado.

CLÁUSULA 13ª. Ao firmar o presente contrato, o(a) ALUNO(A) obriga-se a cumprir o Regimento da FICV e a submeter-se à outras disposições, constantes na legislação aplicável à área de ensino e, ainda, às emanadas de outras fontes legais, desde que regulem supletivamente a matéria, inclusive a Proposta Pedagógica.

CLÁUSULA 14ª. O aluno deverá realizar avaliações, atividades e trabalhos com autoria própria, indicar fontes e referências utilizadas e observar as regras acadêmicas previamente divulgadas.

PARÁGRAFO PRIMEIRO. Configuram violações, entre outras, plágio, falsificação de dados ou documentos, compra ou venda de trabalhos, substituição indevida de autoria, uso não autorizado de material ou ferramenta e auxílio não permitido em avaliação.

PARÁGRAFO SEGUNDO. Diante de indício de violação, a CONTRATADA comunicará os fatos ao aluno, permitirá manifestação e análise das evidências e decidirá de forma motivada, aplicando medida proporcional prevista no regulamento acadêmico, com possibilidade de revisão conforme procedimento institucional, sem prejuízo dos direitos previstos em lei.

PARÁGRAFO TERCEIRO. Nenhuma sanção será aplicada automaticamente sem apuração e oportunidade de manifestação.

CLÁUSULA 15ª. A Faculdade Internacional Cidade Viva disponibiliza uma ampla biblioteca para fomentar e estimular o aprendizado dos seus alunos.

PARÁGRAFO PRIMEIRO. Cada aluno pode pegar 1 (um) livro emprestado por vez, tendo um prazo de devolução de 7 (sete) dias, podendo renovar o empréstimo por mais duas vezes seguidas, caso não haja reserva para o livro pretendido.

PARÁGRAFO SEGUNDO. Em caso de perda ou dano ao livro emprestado ao ALUNO, o RESPONSÁVEL FINANCEIRO deve substituir o livro danificado ou perdido, por outro, de mesma edição ou edição posterior.

PARÁGRAFO TERCEIRO. No caso de Substituição de livro danificado, o livro danificado que fora substituído passará a ser propriedade do aluno.

PARÁGRAFO QUARTO. No caso de atraso na devolução, será cobrada uma multa de R$ 2,00 (dois reais) por dia.

CLÁUSULA 16ª. O(a) ALUNO(A) poderá fazer o trancamento da matrícula, consistente na suspensão temporária da matrícula do ALUNO, sem perda do vínculo com a FICV, somente se observadas as seguintes condições:

a) Só poderá solicitar o trancamento no prazo estabelecido no calendário acadêmico;

b) Deverá ter quitado as mensalidades anteriores ao mês do pedido;

c) Terá que quitar a mensalidade do mês do pedido se a solicitação de trancamento for feita após o dia 01 do referido mês.

CLÁUSULA 17ª. Os pedidos de transferência, cancelamento, desistência, ou trancamento de matrícula deverão ser requisitados por escrito pelo(a) ALUNO(A), diretamente na sede da Faculdade, através de instrumento próprio.

CLÁUSULA 18ª. O(A) ALUNO(A) autoriza, de forma gratuita, a FICV a utilizar sua imagem, voz e nome, quando captados no contexto das atividades institucionais, exclusivamente para fins de divulgação, promoção e registro das atividades, projetos e eventos da Instituição, podendo, para tanto, reproduzi-los e divulgá-los em materiais institucionais, redes sociais, sites, jornais, vídeos, campanhas publicitárias e demais meios de comunicação, físicos ou digitais.

PARÁGRAFO PRIMEIRO. A utilização deverá observar a finalidade desta autorização, sendo vedado o uso da imagem, voz ou nome do(a) ALUNO(A) em contextos que possam causar constrangimento, exposição indevida ou prejuízo à sua honra e reputação.

PARÁGRAFO SEGUNDO. A presente autorização não implica qualquer pagamento ou compensação financeira ao(à) ALUNO(A), a qualquer título, em razão das utilizações realizadas nos limites aqui estabelecidos.

CLÁUSULA 19ª. O presente contrato poderá ser rescindido antes de seu vencimento:

a) Pela FICV, por motivo disciplinar dado pelo(a) ALUNO(a), ou outro previsto no regimento da FICV;

b) Pelos CONTRATANTES, a qualquer tempo, nos termos da Cláusula 7ª;

c) Por mútuo acordo entre as partes.

PARÁGRAFO ÚNICO. A rescisão do contrato por parte da FICV, em decorrência do inadimplemento por parte do ALUNO, não eximirá os CONTRATANTES da responsabilidade de quitar eventuais pendências financeiras que existam até a data da rescisão. Os CONTRATANTES reconhecem que todas as obrigações financeiras, incluindo mensalidades, taxas e encargos, permanecem válidas e exigíveis, mesmo após a rescisão do contrato, e que a FICV poderá tomar as medidas necessárias para a cobrança dos valores devidos.

CLÁUSULA 20ª. Os CONTRATANTES obrigam-se a comunicar à FICV seu novo domicílio e demais dados cadastrais para contato, sempre que houver alteração dos mesmos.

CLÁUSULA 21ª. O(a) ALUNO(a), na sua impossibilidade, previamente autoriza a receberem as comunicações, notificações, boletins, avisos, informações e demais documentos relativos ao contrato no e-mail: {{aluno_email}}

PARÁGRAFO ÚNICO. Qualquer outra pessoa autorizada deverá ser comunicada por escrito à FICV.

CLÁUSULA 22ª. O(A) ALUNO(A) deverá informar à FICV, por meio de formulário próprio disponibilizado pela Instituição, a existência de necessidades específicas que possam demandar recursos de acessibilidade, adaptações razoáveis ou apoio durante sua trajetória acadêmica, inclusive aquelas relacionadas a condições de saúde, deficiência ou aspectos psicológicos e sociais que interfiram no processo de aprendizagem. As informações prestadas serão utilizadas exclusivamente para orientar a adoção das medidas de apoio e acessibilidade cabíveis, observadas as disposições legais relativas à proteção de dados pessoais e sensíveis.

CLÁUSULA 23ª. Os pactuantes signatários deste ajuste de vontades declaram sob as penas da lei, neste ato:

a) Que as cláusulas e condições descritas neste instrumento são de integral compreensão e alcance dos objetivos do presente negócio, pelo que nada poderá ser alegado, futuramente, pelas partes sobre não ter tido conhecimento ou ter sido surpreendido(a);

b) Que as obrigações assumidas pelo RESPONSÁVEL FINANCEIRO neste instrumento estão de acordo com a sua capacidade econômico-financeira;

c) Que se obrigam a guardar, tanto na execução como na conclusão do presente contrato, os princípios da probidade e da boa-fé.

d) Que todas as informações prestadas à FICV são verdadeiras, sob pena de responsabilização civil e criminal.

CLÁUSULA 24ª. Os CONTRATANTES têm ciência da política de privacidade de dados da FICV, autorizando a coleta dos dados nos moldes do ANEXO I, e declara ter ciência clara, livre e inequívoca dos direitos e obrigações decorrentes deste instrumento, que constitui o acordo completo entre as partes, declarando, ainda, ter lido, compreendido e aceito todos os termos e condições desta política.

PARÁGRAFO PRIMEIRO. Considerando a Lei Geral de Proteção de Dados, as partes se obrigam na observância e cumprimento das regras quanto a proteção de dados, inclusive no tratamento de dados pessoais e sensíveis, nos termos do ANEXO I e mediante aditivos e termos específicos, de acordo com a necessidade e/ou obrigação legal de coleta dos dados.

PARÁGRAFO SEGUNDO. A FACULDADE executará os trabalhos a partir das premissas da LGPD, em especial os princípios da finalidade, adequação, transparência, livre acesso, segurança, prevenção e não discriminação no tratamento dos dados.

PARÁGRAFO TERCEIRO. As partes concordam que a coleta e tratamento de dados, sempre que possível e recomendável, observará o consentimento dos CONTRATANTES no fornecimento de dados deverá ser livre, informado, inequívoco e relacionado a uma determinada finalidade.

PARÁGRAFO QUARTO. A FICV se compromete a correta conservação dos dados pessoais e demais dados pertinentes a relação de CONTRATUAL, na vigência do tratamento e após o seu eventual término para cumprimento de obrigação legal ou regulatória do controlador, respeitando os prazos legais trabalhistas, previdenciários e fiscais para guarda de tais dados, nos termos do art. 16 da Lei 13.709/2018.

PARÁGRAFO QUINTO. A CONTRATADA usará as medidas técnicas e organizacionais apropriadas para proteger os Dados Pessoais, levando em conta as técnicas mais avançadas, o custo de aplicação e a natureza, o âmbito, o contexto e as finalidades do tratamento, bem como os riscos apresentados pelo processamento, em particular, devidos à destruição, perda, alteração ou divulgação não-autorizada dos Dados Pessoais, de forma acidental ou ilegal, ou ao acesso aos Dados Pessoais transmitidos, armazenados, ou de outra forma tratados. As medidas de segurança da CONTRATADA atenderão ou excederão as (i) exigências das leis de proteção de dados e (ii) medidas de segurança correspondentes com as boas práticas do ramo de negócios da CONTRATADA.

PARÁGRAFO SEXTO. A FACULDADE esclarece que possui política interna para tratamento em caso de vazamento de dados. Bem como, uma política de privacidade que visa garantir a confidencialidade dos dados coletados.

CLÁUSULA 25ª. A FICV será tida como CONTROLADOR e o OPERADOR, para fins do disposto na Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018), e poderá ser contatado através do número de telefone (83) 3246-7471; do endereço eletrônico (e-mail) privacidade@cidadeviva.org; sediada em João Pessoa/PB, na Rua Luzia Simões Bartolini, 50, Aeroclube, João Pessoa/PB.

PARÁGRAFO PRIMEIRO. O USUÁRIO poderá contatar o FICV a qualquer momento, através dos contatos referidos no parágrafo antecedente, para exercer os direitos previstos na legislação vigente e nesta política.

PARÁGRAFO SEGUNDO. Quando ocorrer o compartilhamento dos dados, de modo que o TRATAMENTO seja realizado por terceiro indicado pelo FICV, o terceiro será tido como OPERADOR, para fins do disposto na Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018).

PARÁGRAFO TERCEIRO. A FICV indicará inequivocamente pessoa para atuar como encarregado da proteção de dados, o qual será responsável por atuar como canal de comunicação entre a FICV (na qualidade de CONTROLADOR) e o USUÁRIO e entre a FICV (na qualidade de CONTROLADOR) e a Autoridade Nacional de Proteção de Dados.

PARÁGRAFO QUARTO. Oportunamente, A FICV indicará o encarregado da proteção de dados em seu sítio eletrônico, como garante o artigo 41 da Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018).

PARÁGRAFO QUINTO. A responsabilidade da FICV, na qualidade de CONTROLADOR e OPERADOR, e de terceiro autorizado pela FICV que atue como OPERADOR seguirá o disposto na Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018) e no Anexo I.

PARÁGRAFO SEXTO. Na hipótese de uma violação de Dados Pessoais, a FICV informará aos CONTRATANTES, por escrito, acerca da violação dos Dados Pessoais, conforme prazo regulatório da ANPD. As informações a serem disponibilizadas pela CONTRATADA incluirão: (i) descrição da natureza da violação dos Dados Pessoais, incluindo as categorias e o número aproximado de titulares de dados implicados, bem como as categorias e o número aproximado de registros de dados implicados; (ii) descrição das prováveis consequências ou das consequências já concretizadas da violação dos Dados Pessoais; e (iii) descrição das medidas adotadas ou propostas para reparar a violação dos Dados Pessoais e mitigar os possíveis efeitos adversos.

CLÁUSULA 26ª. As partes contratantes atribuem ao presente contrato eficácia e força de título executivo extrajudicial, conforme artigo 784, III, do Código de Processo Civil, ficando eleito o foro de João Pessoa para dirimir as dúvidas que o presente contrato possa suscitar.

O presente ajuste tem natureza privada, sendo fruto de consciente opção dos Contratantes pelo ensino particular, regendo-se pelos princípios e dispositivos constitucionais que amparam a liberdade de ensino, o pluralismo pedagógico, o contrato, e por estarem de acordo com todos os termos e condições do presente instrumento, assinam o presente contrato, em duas vias de igual teor e forma, para que produzam seus jurídicos efeitos.

João Pessoa/PB, {{data_atual}}.

## ASSINATURA ELETRÔNICA

Este contrato é aceito eletronicamente pelos CONTRATANTES identificados acima. O aceite registra a data e a hora, o endereço IP, o aparelho utilizado e a versão exata do texto aceito, conforme o comprovante de aceite que acompanha este instrumento.

| FICV | FACULDADE INTERNACIONAL CIDADE VIVA, Secretaria Acadêmica
| ALUNO | {{aluno_nome}}, CPF {{aluno_cpf}}
{{#se !resp_proprio}}| RESPONSÁVEL FINANCEIRO | {{resp_nome}}, CPF {{resp_cpf}}{{/se}}$ct$,
$an$[{"codigo": "anexo-1-lgpd", "titulo": "Anexo I – Termo de Privacidade e Proteção de Dados Pessoais", "corpo": "# ANEXO I\n\n## TERMO DE CIÊNCIA E CONSENTIMENTO PARA TRATAMENTO DE DADOS PESSOAIS\n\nEste documento visa registrar a ciência e a manifestação livre, informada e inequívoca pela qual o Titular concorda com o tratamento de seus dados pessoais e de seus dependentes, para finalidade específica de fornecimento de serviços educacionais pela FACULDADE INTERNACIONAL CIDADE VIVA ao Titulares dos dados e seus representantes legais, ou de suas empresas coligadas, visando proteção à vida e incolumidade física do titular dos dados, além de cumprimento de obrigações legais inerentes ao vínculo obrigacional mantido entre as partes, cumprimento de obrigações legais ou regulatórias, além de defesa judicial do Controlador, exercício de direito da controladora ou quando necessários à tratamento compartilhado de dados necessários à execução, pela administração pública, de políticas públicas previstas em leis ou regulamentos, em conformidade com os artigos 7º e 11º da Lei nº 13.709 – Lei Geral de Proteção de Dados Pessoais (LGPD).\n\nConsidera-se “tratamento de dados” qualquer atividade que utilize um dado pessoal na execução da sua operação, como, por exemplo: coleta, produção, recepção, classificação, utilização, acesso, reprodução, transmissão, distribuição, processamento, arquivamento, armazenamento, eliminação, avaliação ou controle da informação, modificação, comunicação, transferência, difusão ou extração.\n\nPara fins da Política de Privacidade de Dados da FICV e em consonância com o disposto na Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018), considerar-se-á:\n\nBANCO DE DADOS: conjunto estruturado de dados pessoais, estabelecido em um ou em vários locais, em suporte eletrônico ou físico;\n\nTITULAR: pessoa natural a quem se referem os dados pessoais que são objeto de tratamento;\n\nCONTROLADOR: pessoa natural ou jurídica, de direito público ou privado, a quem competem as decisões referentes ao tratamento de dados pessoais;\n\nOPERADOR: pessoa natural ou jurídica, de direito público ou privado, que realiza o tratamento de dados pessoais em nome do controlador; DADO PESSOAL: informação relacionada a pessoa natural identificada ou identificável;\n\nDADO ANONIMIZADO: dado relativo a titular que não possa ser identificado, considerando a utilização de meios técnicos razoáveis e disponíveis na ocasião de seu tratamento;\n\nTRATAMENTO: toda operação realizada com dados pessoais, como as que se referem a coleta, produção, recepção, classificação, utilização, acesso, reprodução, transmissão, distribuição, processamento, arquivamento, armazenamento, eliminação, avaliação ou controle da informação, modificação, comunicação, transferência, difusão ou extração; ANONIMIZAÇÃO: utilização de meios técnicos razoáveis e disponíveis no momento do tratamento, por meio dos quais um dado perde a possibilidade de associação, direta ou indireta, a um indivíduo;\n\nCONSENTIMENTO: manifestação livre, informada e inequívoca pela qual o titular concorda com o tratamento de seus dados pessoais para uma finalidade determinada;\n\nFINALIDADE: realização do tratamento para propósitos legítimos, específicos, explícitos e informados ao titular, sem possibilidade de tratamento posterior de forma incompatível com essas finalidades;\n\nBLOQUEIO: suspensão temporária de qualquer operação de tratamento, mediante guarda do dado pessoal ou do banco de dados;\n\nELIMINAÇÃO: exclusão de dado ou de conjunto de dados armazenados em banco de dados, independentemente do procedimento empregado;\n\nAUTORIDADE NACIONAL: órgão da administração pública indireta responsável por zelar, implementar e fiscalizar o cumprimento da Lei Geral de Proteção de Dados (Lei nº 13.709, de 14 de agosto de 2018), se houver.\n\nAo manifestar sua aceitação para com o presente termo, o TITULAR tem ciência, consente e concorda que a empresa FACULDADE INTERNACIONAL CIDADE VIVA, nome fantasia da FUNDAÇÃO CIDADE VIVA, instituição de ensino, inscrita no CNPJ/MF sob nº 09.491.298/0003-16, Registro no e-MEC 201507003, devidamente autorizado pela PORTARIA Nº 35, DE 18 DE JANEIRO DE 2018, sediada em João Pessoa-PB, na Rua Luzia Simões Bartolini, 50, Aeroclube, João Pessoa/PB, E-mail: privacidade@cidadeviva.org; Telefone: 83-3246-7471 doravante denominada\n\nCONTROLADORA, tome decisões referentes ao tratamento de seus dados pessoais e dos seus dependentes, bem como realize o tratamento de tais dados, envolvendo operações como as que se referem a coleta, produção, recepção, classificação, utilização, acesso, reprodução, transmissão, distribuição, processamento, arquivamento, armazenamento, eliminação, avaliação ou controle da informação, modificação, comunicação, transferência, difusão ou extração.\n\n## DADOS PESSOAIS\n\nA Controladora fica autorizada a tomar decisões referentes ao tratamento e a realizar o tratamento dos seguintes dados pessoais do ALUNO e do RESPONSÁVEL FINANCEIRO:\n\nI. Nome completo;\n\nII. Naturalidade;\n\nIII. Número e imagem da Carteira de Identidade (RG), data de expedição, órgão emissor;\n\nIV. Número e imagem do Cadastro de Pessoas Físicas (CPF);\n\nV. Endereço Residencial completo;\n\nVI. Números de telefone, WhatsApp e endereços de e-mail;\n\nVII. Informações sobre a saúde;\n\nVIII. Endereço IP de Comunicação, verbal e escrita, mantida entre o Titular e o Controlador.\n\nAlém disso, a Controladora fica autorizada a tomar decisões referentes ao tratamento e a realizar o tratamento dos seguintes dados inseridos pelo Titular, com a intenção de efetivar o contrato de serviços educacionais ofertados pela mesma ao beneficiário do Titular, bem como ao titular diretamente.\n\n## FINALIDADES DO TRATAMENTO DOS DADOS\n\na) O tratamento dos dados pessoais listados neste termo tem as seguintes finalidades: Possibilitar que a Controladora identifique e entre em contato com o Titular para fins de relacionamento comercial.\n\nb) Possibilitar que a Controladora elabore contratos comerciais e emita cobranças contra o Titular.\n\nc) Possibilitar que a Controladora cumpra obrigação legal ou regulatória perante os órgãos próprios;\n\nd) Possibilitar que a Controladora envie ou forneça ao Titular, e seus dependentes, seus produtos e serviços, de forma remunerada ou gratuita.\n\ne) Possibilitar que a Controladora estruture e promova a aplicação do plano pedagógico em atenção ao desenvolvimento do beneficiário do Titular.\n\nf) Possibilitar que a Controladora utilize tais dados em Pesquisas de Mercado;\n\ng) Possibilitar que a Controladora utilize tais dados na inscrição, divulgação, premiação dos interessados participantes de Eventos, Prêmios ou Concursos;\n\nh) Possibilitar que a Controladora utilize tais dados na elaboração de relatórios e emissão de produtos e serviços;\n\ni) Possibilitar que a Controladora utilize tais dados para suas peças de Comunicação;\n\nj) Possibilitar que a Controladora utilize tais dados na emissão de Notas Fiscais e documentos educacionais correlatos;\n\nk) Possibilitar que a Controladora utilize tais dados para facilitar a prestação de serviços diversos além dos primariamente contratados, desde que o titular também demonstre interesse em contratar novos serviços;\n\nl) Possibilitar que a Controladora utilize tais dados para manter banco de dados de profissionais do mercado para facilitar o contato em futuros convites para eventos;\n\nm) Possibilitar que a Controladora utilize tais dados para o exercício de direitos em processo judicial, administrativo ou arbitral;\n\nn) Possibilitar que a Controladora utilize tais dados para atender interesses legítimos do controlador ou de terceiros;\n\no) Possibilitar que a Controladora utilize tais dados para proteção do crédito;\n\np) Possibilitar que a Controladora utilize tais dados para a tutela da saúde, a proteção da vida ou da incolumidade física do titular.\n\n## COMPARTILHAMENTO DE DADOS\n\nA Controladora fica autorizada a compartilhar os dados pessoais do Titular com outros agentes de tratamento de dados, a exemplo de bancos, entidades educacionais, cartórios de notas, entes públicos, secretarias de educação, conselho tutelar, empresa de gestão de softwares, dentre outros, caso seja necessário para as finalidades listadas neste termo e para a consecução do contrato havido entre as partes, observados os princípios e as garantias estabelecidas pela Lei nº 13.709.\n\n## SEGURANÇA DOS DADOS\n\nA Controladora responsabiliza-se pela manutenção de medidas de segurança, técnicas e administrativas aptas a proteger os dados pessoais de acessos não autorizados e de situações acidentais ou ilícitas de destruição, perda, alteração, comunicação ou qualquer forma de tratamento inadequado ou ilícito.\n\nEm conformidade ao art. 48 da Lei nº 13.709, o Controlador comunicará ao Titular e à Autoridade Nacional de Proteção de Dados (ANPD) a ocorrência de incidente de segurança que possa acarretar risco ou dano relevante ao Titular.\n\n## TÉRMINO DO TRATAMENTO DOS DADOS\n\nA Controladora poderá manter e tratar os dados pessoais do Titular e de seu beneficiário durante todo o período em que os mesmos forem pertinentes ao alcance das finalidades listadas neste termo e após o fim do contrato, por 10 anos, salvo os de prazo maior duração assim definidos na Legislação pertinente. Dados pessoais anonimizados, sem possibilidade de associação ao indivíduo, poderão ser mantidos por período indefinido.\n\nO titular poderá solicitar via e-mail ou correspondência ao controlador, a qualquer momento, que sejam eliminados os dados pessoais não anonimizados do titular. O titular fica ciente de que poderá ser inviável ao controlador continuar o fornecimento de produtos ou serviços ao titular a partir da eliminação dos dados pessoais.\n\n## DIREITOS DO TITULAR\n\nO Titular tem direito a obter da Controladora, em relação aos dados por ele tratados, a qualquer momento e mediante requisição:\n\nI. Confirmação da existência de tratamento;\n\nII. Acesso aos dados;\n\nIII. Correção de dados incompletos, inexatos ou desatualizados;\n\nIV. Anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade com o disposto na lei nº 13.709;\n\nV. Portabilidade dos dados a outro fornecedor de serviço ou produto, mediante requisição expressa e observados os segredos comercial e industrial, de acordo com a regulamentação do órgão controlador;\n\nVI. Portabilidade dos dados a outro fornecedor de serviço ou produto, mediante requisição expressa, de acordo com a regulamentação da autoridade nacional, observados os segredos comercial e industrial;\n\nVII. Eliminação dos dados pessoais tratados com o consentimento do titular, exceto nas hipóteses previstas no art. 16 da lei nº 13.709;\n\nVIII. Informação das entidades públicas e privadas com as quais o controlador realizou uso compartilhado de dados;\n\nIX. Informação sobre a possibilidade de não fornecer consentimento e sobre as consequências da negativa;\n\nX. Revogação do consentimento, nos termos do § 5º do art. 8º da Lei nº 13.709.\n\n## DIREITO DE REVOGAÇÃO DO CONSENTIMENTO\n\nOs dados com tratamento baseados exclusivamente no consentimento, poderão ter seu consentimento revogado pelo Titular, a qualquer momento, mediante solicitação via e-mail ou correspondência ao Controlador.\n\nA política de dados e o termo de ciência poderão ser alterados pela Controladora, a qualquer tempo, devendo ser informado aos Titulares as alterações havidas na política de privacidade de dados da FICV.\n\n## DECLARAÇÃO DE CIÊNCIA E AUTORIZAÇÃO DE COLETA DE DADOS PESSOAIS\n\nEstou ciente das implicações e do alcance deste documento e concedo as informações contidas na ficha de cadastro à Controladora, autorizando o tratamento necessário para a finalidade de prestação de serviços educacionais, produtos e serviços da Faculdade Internacional Cidade Viva.\n\nAceite eletrônico dos CONTRATANTES, registrado no comprovante que acompanha o contrato."}]$an$::jsonb,
'')
ON CONFLICT (empresa, codigo, versao) DO UPDATE
   SET titulo = EXCLUDED.titulo, corpo = EXCLUDED.corpo, anexos = EXCLUDED.anexos
 WHERE public.contrato_modelos.publicado_em IS NULL;
UPDATE public.contrato_modelos
   SET hash = encode(sha256(convert_to(corpo || anexos::text, 'UTF8')), 'hex')
 WHERE empresa = 'faculdade' AND codigo = 'prestacao-servicos-educacionais' AND versao = 1 AND publicado_em IS NULL;
