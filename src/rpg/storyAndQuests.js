// Narrativa, obxectos, inimigos do folclore galego e progresión de misións
// para "O Segredo das Termas" — ambientado en Cuntis (Pontevedra, Galicia).

export const ITEMS = {
  caldo: {
    id: 'caldo',
    name: 'Caldo Quente',
    shortName: 'Caldo',
    iconKey: 'caldo',
    category: 'consumable',
    consumable: true,
    usableInField: true,
    usableInBattle: true,
    hpRestore: 45,
    lanternRestore: 0,
    saltDamage: 0,
    stunTurns: 0,
    desc: 'Caldo galego fumeante de grelos e pataca. Recupera 45 HP.',
  },
  agua_termal: {
    id: 'agua_termal',
    name: 'Auga Termal',
    shortName: 'Auga Termal',
    iconKey: 'agua_termal',
    category: 'consumable',
    consumable: true,
    usableInField: true,
    usableInBattle: true,
    hpRestore: 35,
    lanternRestore: 25,
    saltDamage: 0,
    stunTurns: 0,
    desc: 'Manancial sulfuroso das antigas Termas. +35 HP e +25 Farol.',
  },
  sal_gruesa: {
    id: 'sal_gruesa',
    name: 'Sal Groso',
    shortName: 'Sal Groso',
    iconKey: 'sal_gruesa',
    category: 'consumable',
    consumable: true,
    usableInField: false,
    usableInBattle: true,
    hpRestore: 0,
    lanternRestore: 0,
    saltDamage: 32,
    stunTurns: 1,
    desc: 'Sal da ría bendicido. En combate dana con forza e atorda 1 quenda.',
  },
  empanada: {
    id: 'empanada',
    name: 'Empanada de Xoubas',
    shortName: 'Empanada',
    iconKey: 'empanada',
    category: 'consumable',
    consumable: true,
    usableInField: true,
    usableInBattle: true,
    hpRestore: 65,
    lanternRestore: 0,
    saltDamage: 0,
    stunTurns: 0,
    desc: 'Empanada dourada de xoubas da ría. Recupera 65 HP.',
  },
  licor_cafe: {
    id: 'licor_cafe',
    name: 'Licor Café da Casa',
    shortName: 'Licor Café',
    iconKey: 'licor_cafe',
    category: 'consumable',
    consumable: true,
    usableInField: true,
    usableInBattle: true,
    hpRestore: 0,
    lanternRestore: 45,
    saltDamage: 0,
    stunTurns: 0,
    desc: 'Grolo recio feito na casa que aviva a chama. Recupera +45 Farol.',
  },
  botas_auga: {
    id: 'botas_auga',
    name: 'Botas de Auga de Reboredo',
    shortName: 'Botas Auga',
    iconKey: 'botas_auga',
    category: 'relic',
    consumable: false,
    usableInField: false,
    usableInBattle: false,
    defBonus: 4,
    desc: 'Botas impermeables de goma recia de Calzados Reboredo. +4 DEF permanente.',
  },
  locion_paco: {
    id: 'locion_paco',
    name: 'Loción de Barbeiro',
    shortName: 'Loción Paco',
    iconKey: 'locion_paco',
    category: 'relic',
    consumable: false,
    usableInField: false,
    usableInBattle: false,
    atkBonus: 3,
    desc: 'Colonia fresca da barbería de Paco que espabila os reflexos. +3 ATQ permanente.',
  },
  decimo_sorte: {
    id: 'decimo_sorte',
    name: 'Décimo da Meiga da Burga',
    shortName: 'Décimo Nº 1',
    iconKey: 'decimo_sorte',
    category: 'relic',
    consumable: false,
    usableInField: false,
    usableInBattle: false,
    desc: 'Décimo selado na Administración Nº 1 da Rúa Colón. Trae boa fortuna contra as meigas!',
  },
  plano_mananciais: {
    id: 'plano_mananciais',
    name: 'Plano dos Mananciais',
    shortName: 'Plano',
    iconKey: 'plano_mananciais',
    category: 'key',
    consumable: false,
    usableInField: false,
    usableInBattle: false,
    desc: 'Mapa antigo da Casa do Concello coas galerías termais baixo o Río Gallo.',
  },
  aceite_bendito: {
    id: 'aceite_bendito',
    name: 'Aceite Bendito',
    shortName: 'Aceite',
    iconKey: 'aceite_bendito',
    category: 'key',
    consumable: false,
    usableInField: false,
    usableInBattle: false,
    desc: 'Óleo de Santa María de Baños. Multiplica ×1.5 a Luz do Farol contra os espíritos.',
  },
};

export const ENEMIES = {
  trasno: {
    id: 'trasno',
    spriteKey: 'trasno',
    name: 'Trasno do Río',
    maxHp: 58,
    atk: 11,
    def: 4,
    xp: 26,
    weakToLantern: true,
    isBoss: false,
    lootItem: 'caldo',
    lootChance: 0.72,
    desc: 'Trasno traveso do Río Gallo que apaga farois e esconde pedras quentes.',
    basicMove: 'Pedrada húmida',
    specialMove: 'Tropezo de brétema',
  },
  meiga: {
    id: 'meiga',
    spriteKey: 'meiga',
    name: 'Meiga da Néboa',
    maxHp: 74,
    atk: 14,
    def: 5,
    xp: 38,
    weakToLantern: true,
    isBoss: false,
    lootItem: 'agua_termal',
    lootChance: 0.78,
    desc: 'Feiticeira errante que tece xeada coa chuvia entre os arcos de pedra.',
    basicMove: 'Esconxuro de orballo',
    specialMove: 'Mal de ollo',
  },
  moura: {
    id: 'moura',
    spriteKey: 'moura',
    name: 'Moura das Fontes',
    maxHp: 94,
    atk: 17,
    def: 7,
    xp: 54,
    weakToLantern: true,
    isBoss: false,
    lootItem: 'sal_gruesa',
    lootChance: 0.82,
    desc: 'Gardiá antiga dos mananciais xeados. Custodia os segredos do subsolo.',
    basicMove: 'Látego de auga fría',
    specialMove: 'Canto da fonte oculta',
  },
  santa_compana: {
    id: 'santa_compana',
    spriteKey: 'santa_compana',
    name: 'Ánima da Santa Compaña',
    maxHp: 175,
    atk: 21,
    def: 9,
    xp: 120,
    weakToLantern: true,
    isBoss: true,
    lootItem: 'agua_termal',
    lootChance: 1.0,
    desc: 'A aparición que encabeza a procesión de candeas sobre as Termas de Cuntis, roubando a súa calor.',
    basicMove: 'Sombra da procesión',
    specialMove: 'Chama xélida da Estadea',
  },
};

export function createInitialGameState() {
  return {
    questStage: 0,
    location: 'Praza da Constitución',
    gold: 45,
    hero: {
      name: 'Brais',
      level: 1,
      hp: 100,
      maxHp: 100,
      lantern: 60,
      maxLantern: 60,
      atk: 16,
      def: 6,
      xp: 0,
      nextXp: 50,
      defending: false,
    },
    inventory: {
      caldo: 2,
      agua_termal: 1,
      sal_gruesa: 1,
      empanada: 0,
      licor_cafe: 0,
      botas_auga: 0,
      locion_paco: 0,
      plano_mananciais: 0,
      aceite_bendito: 0,
    },
    flags: {
      metCarmela: false,
      gotConcelloPlan: false,
      gotTabernaSupplies: false,
      hasBlessedOil: false,
      metAlba: false,
      defeatedBoss: false,
      boughtBoots: false,
      boughtCoat: false,
      gotPacoTrim: false,
      metSuso: false,
    },
    defeatedCount: 0,
  };
}

function addItem(state, itemId, qty = 1) {
  if (!state.inventory) state.inventory = {};
  state.inventory[itemId] = (state.inventory[itemId] || 0) + qty;
}

function restoreHeroFull(state) {
  if (!state.hero) return;
  state.hero.hp = state.hero.maxHp;
  state.hero.lantern = state.hero.maxLantern;
}

function tryPurchase(state, price, insufficientMsg, applyFn) {
  if (!state) return {};
  const gold = state.gold ?? 0;
  if (gold < price) {
    return {
      purchased: false,
      toast: insufficientMsg || `Non tes moedas abondas (precisas ${price}€).`,
    };
  }
  state.gold = gold - price;
  const result = applyFn(state) || {};
  return {
    purchased: true,
    goldSpent: price,
    ...result,
  };
}

function makeBuyItemChoice(label, itemId, price, fallbackState) {
  return {
    label,
    onSelect(s) {
      const target = s || fallbackState;
      const itemName = ITEMS[itemId]?.name || itemId;
      return tryPurchase(
        target,
        price,
        `Fáltanche moedas para ${itemName} (${price}€ · tes ${target?.gold ?? 0}€).`,
        (st) => {
          addItem(st, itemId, 1);
          return {
            itemsGained: [itemId],
            toast: `Mercaches: ${itemName}! (-${price}€)`,
          };
        }
      );
    },
  };
}

export function getActiveQuestInfo(state) {
  const stage = state?.questStage ?? 0;
  const hasSupplies = Boolean(state?.flags?.gotTabernaSupplies);

  switch (stage) {
    case 0:
      return {
        stage: 0,
        title: 'O frío na Praza',
        objective: 'Fala con Dona Carmela na Praza da Constitución.',
        hint: 'As termas arrefriaron baixo o orballo.',
        completed: false,
      };
    case 1:
      return {
        stage: 1,
        title: 'Plano dos Mananciais',
        objective: 'Entra na Casa do Concello e fala con Xosé.',
        hint: hasSupplies
          ? 'Xa tes provisións da Taberna do Gallo. Falta o Plano.'
          : 'Pasa tamén pola Taberna do Gallo (Sabela) a buscar víveres.',
        completed: false,
      };
    case 2:
      return {
        stage: 2,
        title: 'A luz consagrada',
        objective: 'Visita a Igrexa de Santa María de Baños e fala con Antón.',
        hint: hasSupplies
          ? 'O Aceite Bendito permitirá furar o veo da Santa Compaña.'
          : 'Antón pode bendicir o teu farol. Sabela na Taberna garda caldo e sal.',
        completed: false,
      };
    case 3:
      return {
        stage: 3,
        title: 'O Segredo das Termas',
        objective: 'Cruza cara ao Río Gallo e entra nas Termas de Cuntis.',
        hint: 'Busca a Médica Alba onda os baños para deter a procesión.',
        completed: false,
      };
    case 4:
    default:
      return {
        stage: 4,
        title: 'Augas en calma',
        objective: 'As termas volven agromar quentes en Cuntis!',
        hint: 'Misterio resolto. Podes seguir explorando a vila ceibemente.',
        completed: true,
      };
  }
}

export function getNpcDialogue(npcId, state) {
  const stage = state?.questStage ?? 0;
  const flags = state?.flags || {};

  // --- DONA CARMELA (Praza da Constitución) ---
  if (npcId === 'carmela') {
    if (stage === 0) {
      return {
        speaker: 'Dona Carmela',
        portraitKey: 'carmela',
        pages: [
          {
            text: 'Brais, menos mal que chegas! Algo escuro paira esta noite sobre Cuntis baixo o orballo.',
          },
          {
            text: 'As augas termais que levan milenios agromando quentes quedaron xeadas de golpe. Ata o fume das fontes se apagou!',
          },
          {
            text: 'Ao anoitecer vin candeas pálidas aboiando onda o Río Gallo, murmurando coma a mesmísima Santa Compaña. Ninguén se atreve a cruzar a ponte.',
          },
          {
            text: 'Vai primeiro á Casa do Concello e pídelle a Xosé o Plano dos Mananciais. E pásate pola Taberna do Gallo: Sabela darache caldo quente e sal groso.',
          },
        ],
        onComplete(s) {
          s.flags.metCarmela = true;
          if (s.questStage < 1) s.questStage = 1;
          return {
            questChanged: true,
            toast: 'Misión actualizada: Plano dos Mananciais',
          };
        },
      };
    }

    if (stage === 1) {
      return {
        speaker: 'Dona Carmela',
        portraitKey: 'carmela',
        pages: [
          {
            text: 'Non perdas tempo, rapaz. Na Casa do Concello, Xosé garda o Plano dos Mananciais.',
          },
          {
            text: 'Se o frío aperta, a Taberna do Gallo ten o lume aceso e bo caldo de Sabela.',
          },
        ],
        onComplete: () => ({}),
      };
    }

    if (stage === 2) {
      return {
        speaker: 'Dona Carmela',
        portraitKey: 'carmela',
        pages: [
          {
            text: 'Con ese plano xa sabes por onde corre a vea antiga... Agora leva o teu farol á Igrexa de Santa María de Baños.',
          },
          {
            text: 'O padre Antón garda aceite bendito quen de desfacer a brétema das ánimas.',
          },
        ],
        onComplete: () => ({}),
      };
    }

    if (stage === 3) {
      return {
        speaker: 'Dona Carmela',
        portraitKey: 'carmela',
        pages: [
          {
            text: 'O teu farol xa brilla cun ouro distinto... Vai con tino ao cruzar o Río Gallo cara ás Termas de Cuntis.',
          },
          {
            text: 'A Médica Alba estará agardándote onda os baños fríos.',
          },
        ],
        onComplete: () => ({}),
      };
    }

    return {
      speaker: 'Dona Carmela',
      portraitKey: 'carmela',
      pages: [
        {
          text: 'Ai, Brais! Sentes ese vapor morno subindo outra vez por toda a Praza da Constitución? Ule a gloria.',
        },
        {
          text: 'Cuntis nunca esquecerá que erguiches o teu farol contra a Santa Compaña. Queda o tempo que queiras, esta sempre será a túa casa.',
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- XOSÉ (Casa do Concello) ---
  if (npcId === 'xose') {
    if (!flags.gotConcelloPlan && stage < 4) {
      return {
        speaker: 'Xosé (Concello)',
        portraitKey: 'xose',
        pages: [
          {
            text: 'Boas noites, Brais. A estación termal enteira está parada e os vellos rexistros apuntan á falla baixo o Río Gallo.',
          },
          {
            text: 'Toma o Plano dos Mananciais. Marca as galerías romanas que ligan o subsolo da vila directamente coas Termas de Cuntis.',
          },
          {
            text: 'Se a Santa Compaña rolda as fontes, unha chama corrente non chegará. Achégate á Igrexa de Santa María de Baños para que Antón bendiga o teu farol.',
          },
          {
            text: 'E se aínda non pasaches pola Taberna do Gallo, fala con Sabela antes de baixar ao río.',
          },
        ],
        onComplete(s) {
          s.flags.metCarmela = true;
          s.flags.gotConcelloPlan = true;
          addItem(s, 'plano_mananciais', 1);
          if (s.questStage < 2) s.questStage = 2;
          return {
            questChanged: true,
            itemsGained: ['plano_mananciais'],
            toast: 'Obtido: Plano dos Mananciais',
          };
        },
      };
    }

    if (stage < 4) {
      return {
        speaker: 'Xosé (Concello)',
        portraitKey: 'xose',
        pages: [
          {
            text: !flags.hasBlessedOil
              ? 'Xa levas o Plano dos Mananciais. Busca agora a Antón na Igrexa de Santa María de Baños para consagrar o teu farol.'
              : 'Segundo o plano, todas as correntes frías converxen nas Termas de Cuntis. Cruza o Río Gallo e axuda á Médica Alba.',
          },
        ],
        onComplete: () => ({}),
      };
    }

    return {
      speaker: 'Xosé (Concello)',
      portraitKey: 'xose',
      pages: [
        {
          text: 'Os termómetros volveron marcar sesenta graos no manancial principal. Nin nas actas do Concello vira eu cousa igual!',
        },
        {
          text: 'Imos nomearte gardián honorífico das Termas de Cuntis.',
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- SABELA (Taberna do Gallo) ---
  if (npcId === 'sabela') {
    if (!flags.gotTabernaSupplies && stage < 4) {
      return {
        speaker: 'Sabela (Taberna)',
        portraitKey: 'sabela',
        pages: [
          {
            text: 'Entra, entra, que fóra cae un orballo que cala ata os ósos! Vén arrimarte á lareira.',
          },
          {
            text: 'Se vas seguir esas luces raras preto do Río Gallo, non vaias co estómago baleiro nin sen defensa antiga.',
          },
          {
            text: 'Toma Sal Groso da ría —traza un círculo e ata as ánimas frean— e dúas cuncas ben cheas de Caldo Quente.',
          },
        ],
        onComplete(s) {
          s.flags.gotTabernaSupplies = true;
          addItem(s, 'sal_gruesa', 2);
          addItem(s, 'caldo', 2);
          return {
            itemsGained: ['sal_gruesa', 'caldo'],
            toast: 'Recibido: Sal Groso ×2 e Caldo Quente ×2',
          };
        },
      };
    }

    if (stage < 4) {
      const needsCaldo = (state.inventory?.caldo || 0) === 0;
      if (needsCaldo) {
        return {
          speaker: 'Sabela (Taberna)',
          portraitKey: 'sabela',
          pages: [
            {
              text: 'Quedaches sen caldo? Ai, rapaz, iso non se consinte na miña taberna!',
            },
            {
              text: 'Toma outra cunca ben quente da ola e moito ollo ao cruzar a ponte.',
            },
          ],
          onComplete(s) {
            addItem(s, 'caldo', 1);
            return {
              itemsGained: ['caldo'],
              toast: 'Sabela deuche Caldo Quente ×1',
            };
          },
        };
      }

      return {
        speaker: 'Sabela (Taberna)',
        portraitKey: 'sabela',
        pages: [
          {
            text: 'O Sal Groso atorda os espíritos da néboa en combate. Úsao con xeito e mantén aceso o farol.',
          },
          {
            text: !flags.gotConcelloPlan
              ? 'Non esquezas pedir o mapa dos mananciais a Xosé na Casa do Concello.'
              : 'Aquí te agardarei coa ola ao lume ata que volvas.',
          },
        ],
        onComplete: () => ({}),
      };
    }

    return {
      speaker: 'Sabela (Taberna)',
      portraitKey: 'sabela',
      pages: [
        {
          text: 'Hoxe a taberna convida á primeira rolda de caldo e filloas! Mira como cantan outra vez os veciños baixo a chuvia.',
        },
        {
          text: 'Cando queiras repor forzas, Brais, a lareira sempre estará lista.',
        },
      ],
      onComplete(s) {
        restoreHeroFull(s);
        return {
          healed: true,
          toast: 'HP e Farol restaurados onda a lareira',
        };
      },
    };
  }

  // --- PADRE ANTÓN (Igrexa de Santa María de Baños) ---
  if (npcId === 'anton') {
    if (stage < 2) {
      return {
        speaker: 'Padre Antón',
        portraitKey: 'anton',
        pages: [
          {
            text: 'A paz sexa contigo, Brais. Sinto o tremor frío nas lousas de Santa María de Baños.',
          },
          {
            text: 'Se buscas a orixe do mal, trae primeiro o Plano dos Mananciais desde a Casa do Concello para saber cara a onde guiar a chama.',
          },
          {
            text: 'Mentres tanto, descansa un intre onda o cirio.',
          },
        ],
        onComplete(s) {
          restoreHeroFull(s);
          return {
            healed: true,
            toast: 'HP e Farol restaurados na Igrexa',
          };
        },
      };
    }

    if (!flags.hasBlessedOil && stage < 4) {
      return {
        speaker: 'Padre Antón',
        portraitKey: 'anton',
        pages: [
          {
            text: 'Vexo que traes o Plano dos Mananciais de Xosé... Todo cadra cos antigos relatos da parroquia.',
          },
          {
            text: 'A Santa Compaña non aguantará a claridade do Aceite Bendito de Santa María de Baños. Achega o teu farol á pía.',
          },
          {
            text: 'Con este óleo sagrado, a túa Luz do Farol furará o veo das ánimas con lume dourado (×1.5 de dano). Ademais, restaurei o teu vigor.',
          },
          {
            text: 'Cruza agora cara ao Río Gallo e entra nas Termas de Cuntis. A Médica Alba precisa axuda.',
          },
        ],
        onComplete(s) {
          s.flags.hasBlessedOil = true;
          addItem(s, 'aceite_bendito', 1);
          restoreHeroFull(s);
          if (s.questStage < 3) s.questStage = 3;
          return {
            questChanged: true,
            healed: true,
            blessed: true,
            itemsGained: ['aceite_bendito'],
            toast: 'Farol consagrado: Aceite Bendito (HP e Luz ao máximo)',
          };
        },
      };
    }

    if (stage < 4) {
      return {
        speaker: 'Padre Antón',
        portraitKey: 'anton',
        pages: [
          {
            text: 'Que a luz dourada te garde entre a néboa. Deixa que repoña as túas forzas antes de saír cara ás Termas.',
          },
        ],
        onComplete(s) {
          restoreHeroFull(s);
          return {
            healed: true,
            toast: 'HP e Farol restaurados na Igrexa',
          };
        },
      };
    }

    return {
      speaker: 'Padre Antón',
      portraitKey: 'anton',
      pages: [
        {
          text: 'As campás soan limpas sobre o val de Cuntis. As ánimas descansan e o manancial volve sandar.',
        },
        {
          text: 'Se desexas repousar baixo este teito de granito, sempre terás bendición e acougo.',
        },
      ],
      onComplete(s) {
        restoreHeroFull(s);
        return {
          healed: true,
          toast: 'HP e Farol restaurados',
        };
      },
    };
  }

  // --- MÉDICA ALBA (Termas de Cuntis) ---
  if (npcId === 'alba') {
    if (stage < 3) {
      return {
        speaker: 'Médica Alba',
        portraitKey: 'alba',
        pages: [
          {
            text: 'Non te achegues de máis ao estanque central, Brais! A auga volveuse xeo e algo murmura tras o vapor escuro.',
          },
          {
            text: 'Antes de enfrontalo, asegúrate de levar o Plano dos Mananciais (Concello) e o farol bendicido por Antón na Igrexa de Santa María de Baños.',
          },
        ],
        onComplete(s) {
          s.flags.metAlba = true;
          return {};
        },
      };
    }

    if (stage === 3 && !flags.defeatedBoss) {
      let choseToFight = false;
      return {
        speaker: 'Médica Alba',
        portraitKey: 'alba',
        pages: [
          {
            text: 'Chegaches co farol bendito! Levaba horas intentando manter abertas as válvulas do manancial...',
          },
          {
            text: 'Mira como bailan as sombras sobre a bañeira termal: é a Ánima da Santa Compaña, roubando a calor milenaria de Cuntis.',
          },
          {
            text: 'Se ergues agora a Luz do Farol, poderás rachar o veo. Estás preparado para enfrontala?',
            choices: [
              {
                label: 'Erguer o farol e loitar',
                onSelect() {
                  choseToFight = true;
                  return { startBossBattle: 'santa_compana' };
                },
              },
              {
                label: 'Prepararme un intre',
                onSelect() {
                  choseToFight = false;
                  return {};
                },
              },
            ],
          },
        ],
        onComplete(s) {
          s.flags.metAlba = true;
          if (choseToFight) {
            return {
              startBossBattle: 'santa_compana',
              toast: 'A Santa Compaña xorde entre a brétema!',
            };
          }
          return {
            toast: 'Volve onda Alba cando esteas listo.',
          };
        },
      };
    }

    return {
      speaker: 'Médica Alba',
      portraitKey: 'alba',
      pages: [
        {
          text: 'Conseguíchelo, Brais! Escoita como volve ferver o manancial romano e o cristal se cubre outra vez de vapor.',
        },
        {
          text: 'As augas de Cuntis recuperan a súa virtude sandadora. Descansa sempre que volvas polas Termas.',
        },
      ],
      onComplete(s) {
        restoreHeroFull(s);
        return {
          healed: true,
          toast: 'As Termas restauran o teu HP e Farol ao máximo',
        };
      },
    };
  }

  // --- PACO O BARBEIRO (Barbería / Rúas de Cuntis) ---
  if (npcId === 'paco') {
    const gold = state?.gold ?? 0;
    const gotTrim = Boolean(flags.gotPacoTrim);
    return {
      speaker: 'Paco o Barbeiro',
      portraitKey: 'paco',
      pages: [
        {
          text:
            stage >= 4
              ? 'Brais, rapaz! Desde que volveron quentar as Termas, ata a escuma de afeitar me sube con alegría.'
              : 'Home, Brais! Con este orballo e as Termas frías coma un caramelo de xeo, media vila trae os pelos de punta.',
        },
        {
          text: `Tes ${gold}€ no peto. Se sentas un minuto, déixote coma novo coa miña loción segreda de barbería.`,
          choices: [
            {
              label: gotTrim
                ? 'Repaso de barba e loción (15€ · cura total)'
                : 'Cortar o pelo e loción (15€ · +3 ATQ e cura total)',
              onSelect(s) {
                const target = s || state;
                return tryPurchase(
                  target,
                  15,
                  `Precisas 15€ para pasar pola cadeira de Paco (tes ${target?.gold ?? 0}€).`,
                  (st) => {
                    if (!st.flags) st.flags = {};
                    restoreHeroFull(st);
                    if (!st.flags.gotPacoTrim) {
                      st.flags.gotPacoTrim = true;
                      st.hero.atk = (st.hero.atk || 16) + 3;
                      addItem(st, 'locion_paco', 1);
                      return {
                        healed: true,
                        itemsGained: ['locion_paco'],
                        toast: 'Corte impecable! +3 ATQ (Loción de Barbeiro) e cura total (-15€).',
                      };
                    }
                    return {
                      healed: true,
                      toast: 'Barba apurada e loción fresca! HP e Farol ao máximo (-15€).',
                    };
                  }
                );
              },
            },
            {
              label: 'Que se conta por Cuntis?',
              nextPage: 2,
            },
            {
              label: 'Ata logo, Paco',
              onSelect: () => ({}),
            },
          ],
        },
        {
          text:
            stage >= 4
              ? 'Din na praza que escorrentaches a Santa Compaña a golpe de farol! Pepe xa anda servindo grolos no Valenciano para celebralo.'
              : 'Aquí o que máis e o que menos xura que a Santa Compaña anda buscando as Termas porque nin as ánimas aguantan este frío húmido. Iso si: Manolo no Mercamas vende boa empanada e Rosa en Reboredo non dá feito coas botas de auga.',
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- VECIÑA MARUXA (Rúas / Fonte dos Catro Canos) ---
  if (npcId === 'maruxa') {
    return {
      speaker: 'Veciña Maruxa',
      portraitKey: 'maruxa',
      pages:
        stage >= 4
          ? [
              {
                text: 'Ai, meu fillo, mira como volve saír morna a auga pola Fonte dos Catro Canos! Sácame todo o frío das mans.',
              },
              {
                text: 'Ata a néboa rara que baixaba do Río Gallo marchou co vento. Pásate polo Mercamas, que hoxe todo o mundo sorrí!',
              },
            ]
          : [
              {
                text: 'Boas noites, Brais! Acabo de encher o caldeiro na Fonte dos Catro Canos e a auga sae xeada como nunca a vin.',
              },
              {
                text: 'Menos mal que Manolo ten o Mercamas aberto con provisións; se non, con esta néboa tan mesta que sobe do río non habería quen saíse da casa.',
              },
              {
                text: 'Ten tino preto da ponte: onte xuraría que vin luces azuladas bailando sobre a brétema do Río Gallo.',
              },
            ],
      onComplete: () => ({}),
    };
  }

  // --- TENDEIRO MANOLO (Mercamas) ---
  if (npcId === 'manolo') {
    const gold = state?.gold ?? 0;
    return {
      speaker: 'Tendeiro Manolo (Mercamas)',
      portraitKey: 'manolo',
      pages: [
        {
          text: `Benvido ao Mercamas, Brais! Hoxe traio xoubas frescas, sal bendicido da ría e botellas de manancial. Levas ${gold}€ enriba.`,
          choices: [
            makeBuyItemChoice('Mercar Sal Groso (10€)', 'sal_gruesa', 10, state),
            makeBuyItemChoice('Mercar Empanada de Xoubas (12€)', 'empanada', 12, state),
            makeBuyItemChoice('Mercar Auga Termal (15€)', 'agua_termal', 15, state),
            {
              label: 'Só estaba mirando',
              onSelect: () => ({}),
            },
          ],
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- PEPE (Mesón O Valenciano) ---
  if (npcId === 'valenciano') {
    const gold = state?.gold ?? 0;
    return {
      speaker: 'Pepe (O Valenciano)',
      portraitKey: 'valenciano',
      pages: [
        {
          text: `Pasa para dentro, Brais! No Valenciano sempre hai ola quente e licor café para escorrentar a néboa. Tes ${gold}€ en moedas.`,
          choices: [
            makeBuyItemChoice('Mercar Caldo Quente (8€)', 'caldo', 8, state),
            makeBuyItemChoice('Mercar Licor Café da Casa (14€)', 'licor_cafe', 14, state),
            {
              label: 'Algunha pista sobre o río?',
              nextPage: 1,
            },
            {
              label: 'Ata logo, Pepe',
              onSelect: () => ({}),
            },
          ],
        },
        {
          text:
            stage >= 4
              ? 'Co manancial quente outra vez, o Río Gallo volve murmurar tranquilo! Se queres brindar, o licor café da casa nunca falla.'
              : 'Os fregueses que cruzan o Río Gallo din que os Trasnos e as Meigas lle teñen pánico a un farol ben aceso. Se notas que se che apaga a chama, un grolo de Licor Café da Casa devólveche +45 de Farol decontado.',
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- TENDEIRA ROSA (Calzados Reboredo) ---
  if (npcId === 'rosa') {
    const gold = state?.gold ?? 0;
    const hasBoots = Boolean(flags.boughtBoots);
    const hasCoat = Boolean(flags.boughtCoat);
    return {
      speaker: 'Tendeira Rosa (Calzados Reboredo)',
      portraitKey: 'rosa',
      pages: [
        {
          text: `Boas, Brais! En Calzados Reboredo temos o mellor xénero impermeable de toda a comarca para este orballo. Levas ${gold}€ contigo.`,
          choices: [
            {
              label: hasBoots ? 'Botas de Auga (Xa postas)' : 'Botas de Auga (+4 DEF · 25€)',
              onSelect(s) {
                const target = s || state;
                if (target?.flags?.boughtBoots) {
                  return { toast: 'Xa levas postas as Botas de Auga de Reboredo (+4 DEF).' };
                }
                return tryPurchase(
                  target,
                  25,
                  `Precisas 25€ para as Botas de Auga (tes ${target?.gold ?? 0}€).`,
                  (st) => {
                    if (!st.flags) st.flags = {};
                    st.flags.boughtBoots = true;
                    st.hero.def = (st.hero.def || 6) + 4;
                    addItem(st, 'botas_auga', 1);
                    return {
                      itemsGained: ['botas_auga'],
                      toast: 'Botas de Auga de Reboredo equipadas! +4 DEF permanente (-25€).',
                    };
                  }
                );
              },
            },
            {
              label: hasCoat
                ? 'Capa Impermeable (Xa posta)'
                : 'Capa Impermeable (+15 Vida Máx · 20€)',
              onSelect(s) {
                const target = s || state;
                if (target?.flags?.boughtCoat) {
                  return { toast: 'Xa levas posta a Capa Impermeable (+15 Vida Máx).' };
                }
                return tryPurchase(
                  target,
                  20,
                  `Precisas 20€ para a Capa Impermeable (tes ${target?.gold ?? 0}€).`,
                  (st) => {
                    if (!st.flags) st.flags = {};
                    st.flags.boughtCoat = true;
                    st.hero.maxHp = (st.hero.maxHp || 100) + 15;
                    st.hero.hp = Math.min(st.hero.maxHp, (st.hero.hp || 0) + 15);
                    return {
                      toast: 'Capa Impermeable equipada! +15 Vida Máx (-20€).',
                    };
                  }
                );
              },
            },
            {
              label: 'Grazas, Rosa',
              onSelect: () => ({}),
            },
          ],
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- CHARO (Administración de Loterías Nº 1 · A Meiga da Burga, Rúa Colón 4) ---
  if (npcId === 'loteira') {
    return {
      speaker: 'Charo (A Meiga da Burga)',
      portraitKey: 'loteira',
      pages: [
        {
          text:
            stage >= 4
              ? 'Benvido á Administración Nº 1, Brais! Con este vapor quente saíndo da burga outra vez, hoxe seguro que cae un premio gordo en Cuntis!'
              : 'Boas noites, Brais! Benvido á Meiga da Burga, aquí na Rúa Colón 4. Co frío que veu do río a xente anda asustada, pero a nosa meiga da sorte nunca falla!',
        },
        {
          text: 'Queres probar fortuna cun décimo acabado de selar ou saber que conta a lenda da Burga?',
          choices: [
            {
              label: 'Mercar Décimo da Sorte (10€ · Sorteo inmediato!)',
              onSelect(s) {
                const target = s || state;
                return tryPurchase(
                  target,
                  10,
                  `Precisas 10€ para un décimo da Meiga da Burga (tes ${target?.gold ?? 0}€).`,
                  (st) => {
                    addItem(st, 'decimo_sorte', 1);
                    const roll = Math.random();
                    if (roll < 0.14) {
                      st.gold += 100;
                      return {
                        toast: 'O GORDO DE CUNTIS!! Gañaches +100€ na Meiga da Burga!',
                        playedCoin: true,
                      };
                    }
                    if (roll < 0.44) {
                      st.gold += 35;
                      return {
                        toast: 'PEDREA!! Tocáronche +35€ co décimo da Meiga da Burga!',
                        playedCoin: true,
                      };
                    }
                    if (roll < 0.78) {
                      st.gold += 15;
                      return {
                        toast: 'Reintegro con propina! Recuperas +15€ e gardas o Décimo da Sorte.',
                        playedCoin: true,
                      };
                    }
                    return {
                      toast: 'Esta vez non tocou premio, pero gardas o Décimo da Meiga da Burga (-10€).',
                    };
                  }
                );
              },
            },
            {
              label: 'Que conta a lenda da Meiga da Burga?',
              nextPage: 2,
            },
            {
              label: 'Ata logo, Charo!',
              onSelect: () => ({}),
            },
          ],
        },
        {
          text: 'Din os maiores que a burga quente de Cuntis gardaba o segredo da boa sorte da vila. Se a Santa Compaña arrefría o manancial, só un farol con aceite bendito pode devolverlle a calor!',
        },
      ],
      onComplete: () => ({}),
    };
  }

  // --- CHARI (Veciña · Praza da Constitución & Rúa Colón) ---
  if (npcId === 'chari') {
    return {
      speaker: 'Chari',
      portraitKey: 'chari',
      pages:
        stage >= 4
          ? [
              {
                text: 'Que ben se pasea agora entre a Praza da Constitución e a Rúa Colón, Brais! Ata este orballo miúdo parece máis doce co vapor quente subindo das Termas.',
              },
              {
                text: 'Vou pasar a saudar a miña amiga Charo á Meiga da Burga, na Rúa Colón, 4, a ver se hoxe nos sorrí un décimo da sorte para celebrar!',
              },
              {
                text: 'Iso si, antes cóntoche o mellor: Paco o Barbeiro xa está na barbería xurando que soubo antes ca ninguén como escorrentaches a Santa Compaña. Non hai segredo en Cuntis que lle dure cinco minutos!',
              },
            ]
          : [
              {
                text: 'Boas noites, Brais! Vaites cun orballo... Eu que saín dar unha volta pola Praza da Constitución e a Rúa Colón e xa levo a media melena morena toda humedecida!',
              },
              {
                text: 'Se precisas un pouco de boa sorte para esta noite tan fría, pásate pola Meiga da Burga, na Rúa Colón, 4. A miña amiga Charo sempre ten un décimo que che alegra o día!',
              },
              {
                text: 'E se queres saber o último conto da vila, pregunta por Paco o Barbeiro: entre tesoiras e escuma sabe todos os rumores de Cuntis antes de que saian na praza!',
              },
            ],
      onComplete: () => ({}),
    };
  }

  // --- SUSO (Veciño · Rúa Bernardo Sagasta) ---
  if (npcId === 'suso') {
    if (!flags.metSuso) {
      return {
        speaker: 'Suso',
        portraitKey: 'suso',
        pages: [
          {
            text:
              stage >= 4
                ? 'Boas noites, Brais! Eu sigo co meu paseo de cada serán pola Rúa Bernardo Sagasta, pero hoxe dá gusto: marchou aquela néboa xeada que subía do Río Gallo e da Ponte do Río Gallo!'
                : 'Boas noites, Brais! Eu baixo pasear pola Rúa Bernardo Sagasta cada serán, pero estes días a néboa xeada que sobe do Río Gallo e da Ponte do Río Gallo ten a toda a veciñanza co corazón nun puño.',
          },
          {
            text:
              stage >= 4
                ? 'As Termas de Cuntis volven botar vapor quente como nos mellores tempos! Aínda así, toma esta botella de Auga Termal que levaba de reserva no peto; nunca sobra no camiño.'
                : 'Cando ata nas Termas de Cuntis arrefría a auga, malo! Mira, levo aquí unha botella de Auga Termal de reserva no peto: cóllea para o camiño, que che vai vir de marabilla.',
          },
        ],
        onComplete(s) {
          if (!s) return {};
          if (!s.flags) s.flags = {};
          if (s.flags.metSuso) return {};
          s.flags.metSuso = true;
          addItem(s, 'agua_termal', 1);
          return {
            itemsGained: ['agua_termal'],
            toast: 'Suso deuche unha Auga Termal!',
          };
        },
      };
    }

    return {
      speaker: 'Suso',
      portraitKey: 'suso',
      pages:
        stage >= 4
          ? [
              {
                text: 'Que gusto dá volver pasear tranquilo pola Rúa Bernardo Sagasta, Brais! Nin sombra da néboa xeada do Río Gallo nin sustos na Ponte do Río Gallo.',
              },
              {
                text: 'Coas Termas de Cuntis quentes outra vez, toda a vila volveu respirar. Cando queiras botar outro paseo, aquí me atopas!',
              },
            ]
          : [
              {
                text: 'Ando aínda polo paseo da Rúa Bernardo Sagasta, Brais. Coida ben esa Auga Termal e ten moito tino se baixas cara ao Río Gallo ou á Ponte do Río Gallo.',
              },
              {
                text: 'A néboa segue moi fría preto das Termas de Cuntis, así que leva o farol ben alto!',
              },
            ],
      onComplete: () => ({}),
    };
  }

  // Alternativa segura para calquera veciño decorativo
  return {
    speaker: 'Veciño de Cuntis',
    portraitKey: 'carmela',
    pages: [
      {
        text:
          stage >= 4
            ? 'Que gozo volver sentir o vapor quente das Termas baixo esta chuvia mansa!'
            : 'Esta chuvia trae un frío estraño hoxe... Fala con Dona Carmela na Praza da Constitución.',
      },
    ],
    onComplete: () => ({}),
  };
}
