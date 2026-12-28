import type { Game } from '../core/game'
import type { PhaseId } from '../core/types'
import type { SceneFactory } from '../scenes/scene'
import { Feats } from '../ui/feats'
import type { Page } from './page'
import { courtScene } from './court/scene'
import { loopScene } from './loop/scene'
import { LOOP } from './loop/panel'
import { reactorScene } from './reactor/scene'
import { REACTOR } from './reactor/panel'
import { gatheringScene } from './gathering/scene'
import { GATHERING } from './gathering/panel'
import { sphereScene } from './sphere/scene'
import { SPHERE } from './sphere/panel'
import { giantScene } from './giant/scene'
import { GIANT } from './giant/panel'
import { novaScene } from './nova/scene'
import { NOVA } from './nova/panel'
import { holeScene } from './hole/scene'
import { HOLE } from './hole/panel'

export const FACTORIES: Record<PhaseId, SceneFactory> = {
  1: courtScene, 2: courtScene, 3: courtScene, 4: loopScene, 5: reactorScene,
  6: gatheringScene, 7: sphereScene, 8: giantScene, 9: novaScene, 10: holeScene,
}
/** The panel of each phase, page by page. */
export const PANELS: Partial<Record<PhaseId, Page[]>> = {
  4: LOOP, 5: REACTOR, 6: GATHERING, 7: SPHERE, 8: GIANT, 9: NOVA, 10: HOLE,
}
/** Goals for playing by hand come last in every phase. */
const LAST: Page = { id: 'feats', name: 'Feats', view: Feats, on: (g) => g.feats().length > 0 }
export const pagesOf = (g: Game) => {
  const all = PANELS[g.s.phase]
  return all ? [...all, LAST].filter((p) => p.on?.(g) ?? true) : []
}
