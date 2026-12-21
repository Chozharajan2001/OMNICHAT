// Shared TypeScript types for OmniChat

export enum Role {
    system = "system",
    user = "user",
    assistant = "assistant",
}

export interface User {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
    emailVerified?: Date | null;
}

export interface UserApiKey {
    id: string;
    userId: string;
    providerId: string;
    encryptedKey: string;
    keyHint: string;
    isValid: boolean;
    lastValidatedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface UserPreference {
    id: string;
    userId: string;
    defaultProviderId: string;
    defaultModelId: string;
    defaultSystemPrompt?: string;
    theme: string;
    sendWithEnter: boolean;
    showTokenCount: boolean;
}

export interface Conversation {
    id: string;
    userId: string;
    title: string;
    modelId: string;
    providerId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Message {
    id: string;
    conversationId: string;
    role: Role;
    content: string;
    modelId?: string;
    providerId?: string;
    tokenCount?: number;
    cost?: number;
    createdAt: Date;
}
