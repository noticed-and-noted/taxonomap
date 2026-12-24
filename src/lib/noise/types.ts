import type { AllowedLicence } from '~/lib/gbif/licence';

/** One real recording, and where in it the noise begins. */
export interface NoiseRecording {
  url: string;
  licence: AllowedLicence;
  /** Whoever recorded it; absent when they waived credit without a name. */
  creator?: string;
  /** The iNaturalist observation, which names the animal, so it is linked only after the guess. */
  observationUrl: string;
  startSeconds: number;
}

/** An animal in What On Earth Was That?, with its noise and the wrong answers it is offered among. */
export interface Noise {
  slug: string;
  taxonKey: number;
  name: string;
  scientificName: string;
  /** Real animals that could plausibly have made the noise. */
  decoys: string[];
  /** A wrong answer that is only there to be funny. */
  absurdDecoy: string;
  fact: string;
  recording: NoiseRecording;
}

/** How a round went. */
export interface RoundResult {
  slug: string;
  isNamed: boolean;
  /** How far the pin landed from the nearest place the animal is recorded; null when no pin was scored. */
  distanceKm: number | null;
  points: number;
}
