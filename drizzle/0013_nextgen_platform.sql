ALTER TABLE `studentProfiles` MODIFY COLUMN `selectionJson` mediumtext NULL;

CREATE TABLE IF NOT EXISTS `lessonProgressRecords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `subjectId` varchar(80) NOT NULL,
  `branchId` varchar(80) NOT NULL,
  `nodeId` varchar(100) NOT NULL,
  `state` enum('not_started','in_progress','completed','blocked','awaiting_homework','awaiting_exam','confirmed_mastery') NOT NULL DEFAULT 'not_started',
  `legacyState` varchar(40) NULL DEFAULT NULL,
  `homeworkCompleted` boolean NOT NULL DEFAULT false,
  `examPassed` boolean NOT NULL DEFAULT false,
  `masteryConfirmed` boolean NOT NULL DEFAULT false,
  `blockerReason` varchar(400) NULL DEFAULT NULL,
  `source` varchar(60) NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lesson_progress_user_subject_node_unique` (`userId`, `subjectId`, `nodeId`),
  KEY `lesson_progress_user_subject_state_idx` (`userId`, `subjectId`, `state`),
  CONSTRAINT `lesson_progress_records_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `aiApprovalProposals` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `conversationId` int NULL DEFAULT NULL,
  `workflowRunId` int NULL DEFAULT NULL,
  `proposalType` enum('reschedule_task','reprioritize_task','create_task','update_task','rebalance_day','apply_plan_patch') NOT NULL,
  `title` varchar(200) NOT NULL,
  `rationale` text NOT NULL,
  `impactSummary` varchar(500) NOT NULL,
  `payloadJson` mediumtext NOT NULL,
  `status` enum('pending','approved','rejected','expired') NOT NULL DEFAULT 'pending',
  `decidedAt` timestamp NULL DEFAULT NULL,
  `executedResultJson` text NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ai_approval_proposals_user_status_created_idx` (`userId`, `status`, `createdAt`),
  CONSTRAINT `ai_approval_proposals_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `aiWorkflowRuns` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `workflowType` varchar(60) NOT NULL,
  `status` enum('running','completed','failed','awaiting_approval','blocked') NOT NULL,
  `providerId` varchar(60) NOT NULL,
  `modelId` varchar(120) NOT NULL,
  `stagesJson` mediumtext NOT NULL,
  `inputSummary` varchar(500) NOT NULL,
  `outputSummary` text NULL DEFAULT NULL,
  `promptTokens` int NULL DEFAULT NULL,
  `completionTokens` int NULL DEFAULT NULL,
  `durationMs` int NULL DEFAULT NULL,
  `errorMessage` varchar(500) NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `completedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ai_workflow_runs_user_created_idx` (`userId`, `createdAt`),
  CONSTRAINT `ai_workflow_runs_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `imageWorkspaceAssets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `title` varchar(180) NOT NULL,
  `kind` enum('reference_upload','generated_image','study_diagram') NOT NULL,
  `prompt` text NULL DEFAULT NULL,
  `subjectId` varchar(80) NULL DEFAULT NULL,
  `nodeId` varchar(100) NULL DEFAULT NULL,
  `tags` varchar(320) NOT NULL DEFAULT '',
  `mimeType` varchar(120) NOT NULL,
  `width` int NULL DEFAULT NULL,
  `height` int NULL DEFAULT NULL,
  `sizeBytes` int NOT NULL,
  `storageMode` enum('local_dev','cloud_s3','inline_svg') NOT NULL DEFAULT 'local_dev',
  `fileKey` varchar(512) NOT NULL,
  `fileUrl` mediumtext NOT NULL,
  `parentAssetId` int NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `image_workspace_assets_user_kind_created_idx` (`userId`, `kind`, `createdAt`),
  CONSTRAINT `image_workspace_assets_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `imageGenerationJobs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `mode` enum('generate','edit','variation','study_diagram') NOT NULL,
  `providerId` varchar(60) NOT NULL,
  `modelId` varchar(120) NULL DEFAULT NULL,
  `prompt` text NOT NULL,
  `negativePrompt` text NULL DEFAULT NULL,
  `referenceAssetId` int NULL DEFAULT NULL,
  `aspectRatio` varchar(16) NOT NULL DEFAULT '1:1',
  `status` enum('queued','running','completed','failed','blocked_missing_credentials') NOT NULL DEFAULT 'queued',
  `progressPct` int NOT NULL DEFAULT 0,
  `failureReason` varchar(500) NULL DEFAULT NULL,
  `resultAssetId` int NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `image_generation_jobs_user_created_idx` (`userId`, `createdAt`),
  CONSTRAINT `image_generation_jobs_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `integrationConnections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `providerKey` varchar(60) NOT NULL,
  `status` enum('connected','configured_readonly','not_configured','disconnected','error','requires_authorization') NOT NULL DEFAULT 'not_configured',
  `enabled` boolean NOT NULL DEFAULT false,
  `permissionsJson` text NOT NULL,
  `configMetaJson` text NOT NULL,
  `lastSyncAt` timestamp NULL DEFAULT NULL,
  `lastError` varchar(400) NULL DEFAULT NULL,
  `revokedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `integration_connections_user_provider_unique` (`userId`, `providerKey`),
  CONSTRAINT `integration_connections_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `guardianShareSettings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `enabled` boolean NOT NULL DEFAULT false,
  `guardianLabel` varchar(120) NOT NULL DEFAULT 'ولي الأمر',
  `showTaskCompletion` boolean NOT NULL DEFAULT true,
  `showExamDates` boolean NOT NULL DEFAULT true,
  `showCurriculumProgress` boolean NOT NULL DEFAULT true,
  `showScheduleConsistency` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `guardianShareSettings_userId_unique` (`userId`),
  CONSTRAINT `guardian_share_settings_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
