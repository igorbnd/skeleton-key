// Public entry point of the platform module.
export { detectCapabilities, chooseMode } from './capabilities';
export type { CapabilityEnv, CapabilityReport, Mode, ModeReason } from './capabilities';
export { createHandleStore, persistOnce, DB_NAME } from './handle-store';
export type {
  HandleRecord,
  HandleStore,
  HandleStoreDeps,
  IDBDatabaseLike,
  IDBFactoryLike,
  PersistEnv,
} from './handle-store';
export { observeNetwork, groupByOrigin } from './network-monitor';
export type { ResourceEntryLike, OriginGroup } from './network-monitor';
export { permissionReducer, createPermissionController } from './permissions';
export type {
  PermissionAnswer,
  PermissionController,
  PermissionControllerDeps,
  PermissionEffect,
  PermissionEvent,
  PermissionState,
  PermissionStep,
} from './permissions';
