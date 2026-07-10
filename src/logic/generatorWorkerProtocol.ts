import { type GeneratedPlayPuzzle } from './generator'
import { type PlayPuzzle } from './puzzles'

export type GeneratorWorkerOptions = {
  rows: number
  cols: number
  seed: number | string
  maxAttempts: number
  maxSolverNodes: number
  curationCandidates: number
  clueVariantsPerLayout: number
}

export type GeneratorWorkerRequest = {
  id: number
  type: 'generate'
  options: GeneratorWorkerOptions
}

export type GeneratorWorkerMetrics = {
  seed: GeneratedPlayPuzzle['generator']['seed']
  attempts: GeneratedPlayPuzzle['generator']['attempts']
  uniquenessSearchNodes: GeneratedPlayPuzzle['generator']['uniquenessSearchNodes']
  curation: GeneratedPlayPuzzle['generator']['curation']
  difficulty: GeneratedPlayPuzzle['generator']['difficulty']
}

export type GeneratorWorkerSuccess = {
  id: number
  type: 'generated'
  encoded: string
  difficulty: PlayPuzzle['difficulty']
  metrics: GeneratorWorkerMetrics
}

export type GeneratorWorkerFailure = {
  id: number
  type: 'failed'
  message: string
}

export type GeneratorWorkerResponse =
  GeneratorWorkerSuccess | GeneratorWorkerFailure
