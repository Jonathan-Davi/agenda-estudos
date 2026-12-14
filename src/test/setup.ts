import { beforeEach } from 'vitest'
import { createMemoryStore } from '@/db/store/memoryStore'
import { setStore } from '@/db/store'

// Cada teste começa com um store vazio, sem depender de login nem de rede.
beforeEach(() => setStore(createMemoryStore()))
