import { generatePlayPuzzle } from './generator'
import { encodePlayPuzzle } from './puzzleUrl'
import {
  type GeneratorWorkerRequest,
  type GeneratorWorkerResponse,
} from './generatorWorkerProtocol'

const postResponse = (response: GeneratorWorkerResponse) => {
  self.postMessage(response)
}

self.addEventListener(
  'message',
  (event: MessageEvent<GeneratorWorkerRequest>) => {
    if (event.data.type !== 'generate') return

    try {
      const puzzle = generatePlayPuzzle(event.data.options)

      postResponse({
        id: event.data.id,
        type: 'generated',
        encoded: encodePlayPuzzle(puzzle),
        difficulty: puzzle.difficulty,
        metrics: {
          seed: puzzle.generator.seed,
          attempts: puzzle.generator.attempts,
          uniquenessSearchNodes: puzzle.generator.uniquenessSearchNodes,
          curation: puzzle.generator.curation,
          difficulty: puzzle.generator.difficulty,
        },
      })
    } catch (error) {
      postResponse({
        id: event.data.id,
        type: 'failed',
        message: error instanceof Error ? error.message : String(error),
      })
    }
  },
)
