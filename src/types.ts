export interface Media {
  url: string;
  caption?: string;
  copyright?: string;
  comments?: string;
}

export interface Entity {
  id: string;
  name: string;
}

export interface EntityNode {
  id: string;
  name: string;
  children: EntityNode[];
  isGroup: boolean;
  isDimmed?: boolean; // Optional property for rendering state
}

export type FeatureType = 'state' | 'numeric' | 'text';
export type ScoreType = '0' | '1' | '2' | '3' | '4' | '5'; // 0=absent, 1=common, 2=rare, 3=uncertain, 4=common&misinterpret, 5=rare&misinterpret

export interface Feature {
  id: string;
  name: string;
  type: FeatureType;
  isState: boolean;
  parentName?: string;
  description?: string;
  base_unit?: string;
  unit_prefix?: string;
  matchType?: 'OR' | 'AND' | 'SINGLE';
}

export interface FeatureNode {
  id: string;
  name: string;
  type: FeatureType;
  isState: boolean;
  children: FeatureNode[];
}

export type Language = 'en' | 'pt-br' | 'pt-pt' | 'es' | 'ru' | 'zh' | 'ja' | 'ko' | 'fr' | 'de' | 'la' | 'it' | 'el' | 'hi' | 'ar' | 'he';
export type Theme = 'light' | 'dark';

export interface StateScore {
  value: ScoreType;
}

export interface NumericScore {
  min: number;
  max: number;
}

export type Score = StateScore | NumericScore;

export interface Characteristic {
  text: string;
  parent: string;
  type: 'state' | 'numeric';
  score?: ScoreType;
  scoreName?: string;
  scoreColor?: string;
  scoreIcon?: string;
}

export interface EntityProfile {
  name: string;
  description?: string;
  characteristics: Characteristic[];
}

export interface KeyData {
  keyTitle: string;
  keyAuthors: string;
  keyDescription: string;
  allEntities: Map<string, Entity>;
  entityTree: EntityNode[];
  allFeatures: Map<string, Feature>;
  entityMedia: Map<string, Media[]>;
  featureMedia: Map<string, Media[]>;
  featureTree: FeatureNode[];
  entityScores: Map<string, Map<string, Score>>;
  entityProfiles: Map<string, EntityProfile>;
  totalFeaturesCount: number;
  featureListForAI: { id: string; type: FeatureType; description: string }[];
  parsingErrors: string[];
}

export interface ChosenFeature {
  value?: string | number; // value for numeric features
}

export interface DraftStateValue {
  id: string;
  name: string;
  color?: string;
  iconType?: string;
}

export interface DraftState {
  id: string;
  name: string;
  description?: string;
  media?: Media[];
  values?: DraftStateValue[];
}

export interface DraftFeature {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
  type: 'numeric' | 'state';
  states: DraftState[];
  media?: Media[];
  base_unit?: string;
  unit_prefix?: string;
  matchType?: 'OR' | 'AND' | 'SINGLE';
}

export interface DraftEntity {
  id: string;
  name: string;
  description?: string;
  parentId?: string;
  scores: Record<string, string | { min: number; max: number }>;
  media?: Media[];
}

export interface DraftKeyData {
  title: string;
  authors: string;
  description: string;
  features: DraftFeature[];
  entities: DraftEntity[];
}

export type ModalState =
  | { type: 'none' }
  | { type: 'entity'; entityId: string }
  | { type: 'feature'; featureId: string }
  | { type: 'keyInfo' }
  | { type: 'preferences' }
  | { type: 'lightbox'; media: Media[]; startIndex: number }
  | { type: 'confirmClear' }
  | { type: 'confirmClearData' }
  | { type: 'selectImportMode'; pendingFile?: File };

export interface GeminiFeatureMatch {
  id: string;
  description: string;
  value?: string;
}

export interface GeminiEntityMatch {
  id: string;
  name: string;
  score: number;
}

export interface GeminiResponse {
  updated_description: string;
  features_used: GeminiFeatureMatch[];
  entities_used?: { id: string; name: string }[];
  answer?: string;
  suggested_features?: any[];
  suggested_entities?: any[];
}

// Raw message structure for storing in state
export type AiMessageType = 'ready' | 'response' | 'error' | 'no_features';

export interface AiMessageVersion {
  aiType: AiMessageType;
  data?: GeminiResponse;
  errorText?: string;
  draftSnapshot?: DraftKeyData;
}

export interface RawChatMessage {
  sender: 'user' | 'ai';
  content?: string; // For user messages
  aiType?: AiMessageType;
  data?: GeminiResponse; // For 'response' type
  errorText?: string; // for 'error' type
  versions?: AiMessageVersion[];
  currentVersionIndex?: number;
  draftSnapshot?: DraftKeyData;
  imageUrl?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface ChatMessage {
  sender: 'user' | 'ai';
  content: string;
  data?: GeminiResponse;
  versions?: AiMessageVersion[];
  currentVersionIndex?: number;
  imageUrl?: string;
  draftSnapshot?: DraftKeyData;
}
