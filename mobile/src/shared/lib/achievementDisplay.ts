import { ImageSourcePropType } from 'react-native';

const CLAY = '#a37a4f';
const CLAY_DEEP = '#7a5533';
const TEAL = '#5c8567';
const SAGE_DEEP = '#3d6648';
const EMBER = '#a33028';
const RUST = '#c2380a';

export const ACHIEVEMENT_IMAGES: Record<string, ImageSourcePropType> = {
  'first-catch': require('../../../assets/achievements/first-catch.png'),
  'delay-win': require('../../../assets/achievements/delay-win.png'),
  'longer-fuse': require('../../../assets/achievements/longer-fuse.png'),
  'returned-once': require('../../../assets/achievements/returned-once.png'),
  'comeback-rep': require('../../../assets/achievements/comeback-rep.png'),
  'returned-three': require('../../../assets/achievements/returned-three.png'),
  'friction-builder': require('../../../assets/achievements/friction-builder.png'),
  'pattern-found': require('../../../assets/achievements/pattern-found.png'),
  'clean-rep': require('../../../assets/achievements/clean-rep.png'),
  'range-unlock': require('../../../assets/achievements/range-unlock.png'),
};

export const ACHIEVEMENT_CATEGORY: Record<string, { label: string; color: string; textColor: string }> = {
  'first-catch': { label: 'Awareness', color: CLAY, textColor: CLAY_DEEP },
  'pattern-found': { label: 'Awareness', color: CLAY, textColor: CLAY_DEEP },
  'delay-win': { label: 'Delay', color: TEAL, textColor: SAGE_DEEP },
  'longer-fuse': { label: 'Delay', color: TEAL, textColor: SAGE_DEEP },
  'returned-once': { label: 'Return', color: EMBER, textColor: EMBER },
  'returned-three': { label: 'Return', color: EMBER, textColor: EMBER },
  'friction-builder': { label: 'Friction', color: CLAY, textColor: CLAY_DEEP },
  'clean-rep': { label: 'Endurance', color: RUST, textColor: RUST },
  'range-unlock': { label: 'Endurance', color: RUST, textColor: RUST },
  'comeback-rep': { label: 'Endurance', color: RUST, textColor: RUST },
};
