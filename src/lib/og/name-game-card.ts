/** Open Graph image for Real or Ridiculous (1200×630 PNG), drawn at build. Node only. */
import { COLOURS, element, renderCard, WIDTH, HEIGHT, wordmark, type El } from './species-card';

/** One of the two answers, drawn as the game's button. */
const answerButton = (label: string): El =>
  element(
    'div',
    {
      display: 'flex',
      padding: '20px 44px',
      marginRight: 24,
      border: `2px solid ${COLOURS.subtle}`,
      borderRadius: 8,
      fontSize: 36,
      fontWeight: 600,
    },
    label,
  );

/** The game's card: a real name that looks made up, and the question. */
const nameGameCard = (art: string): El =>
  element(
    'div',
    {
      width: WIDTH,
      height: HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '64px 72px',
      boxSizing: 'border-box',
      background: COLOURS.bg,
      color: COLOURS.text,
      fontFamily: 'Lexend',
    },
    [
      wordmark(art),
      element('div', { display: 'flex', flexDirection: 'column' }, [
        element(
          'div',
          { fontFamily: 'Serif', fontWeight: 600, fontSize: 100, lineHeight: 1.05 },
          'Tasselled wobbegong',
        ),
        element('div', { fontSize: 38, color: COLOURS.muted, marginTop: 24 }, 'Real animal, or did we make it up?'),
      ]),
      element('div', { display: 'flex' }, [answerButton('Ridiculous'), answerButton('Real')]),
    ],
  );

/** The card as PNG bytes. */
export const renderNameGameCard = (): Promise<Buffer> => renderCard(nameGameCard);
