-- AlterTable
ALTER TABLE `members` ADD COLUMN `photoFileId` VARCHAR(191) NULL,
    ADD COLUMN `photoUpdatedAt` DATETIME(3) NULL,
    ADD COLUMN `photoVisible` BOOLEAN NOT NULL DEFAULT true,
    MODIFY `status` ENUM('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED', 'EXPIRED', 'REVOKED', 'ARCHIVED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('MEMBER_REGISTERED', 'ACCOUNT_VALIDATED', 'NEW_ANNOUNCEMENT', 'NEW_EVENT', 'NEW_OPPORTUNITY', 'CANDIDACY_OPEN', 'CANDIDACY_VALIDATED', 'VOTING_OPEN', 'VOTE_REMINDER', 'VOTING_CLOSED', 'RESULTS_PUBLISHED', 'CONTRIBUTION_DUE', 'MEMBERSHIP_SUBMITTED', 'MEMBERSHIP_APPROVED', 'MEMBERSHIP_REJECTED', 'MEMBERSHIP_SUSPENDED', 'MEMBERSHIP_REVOKED', 'MEMBERSHIP_EXPIRED', 'MEMBERSHIP_RENEWAL_SUBMITTED', 'MEMBERSHIP_RENEWED', 'MEMBERSHIP_CARD_ISSUED', 'MEMBERSHIP_CARD_REISSUED', 'MEMBERSHIP_CARD_SUSPENDED', 'MEMBERSHIP_CARD_REVOKED') NOT NULL;

-- CreateTable
CREATE TABLE `membership_requests` (
    `id` VARCHAR(191) NOT NULL,
    `memberId` VARCHAR(191) NOT NULL,
    `type` ENUM('INITIAL', 'RENEWAL') NOT NULL DEFAULT 'INITIAL',
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `message` TEXT NULL,
    `decisionReason` TEXT NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `membership_requests_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `membership_requests_memberId_status_idx`(`memberId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `memberships` (
    `id` VARCHAR(191) NOT NULL,
    `memberId` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'SUSPENDED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `startsAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `endedAt` DATETIME(3) NULL,
    `statusReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `memberships_requestId_key`(`requestId`),
    INDEX `memberships_memberId_status_idx`(`memberId`, `status`),
    INDEX `memberships_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `memberships_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `membership_cards` (
    `id` VARCHAR(191) NOT NULL,
    `membershipId` VARCHAR(191) NOT NULL,
    `memberId` VARCHAR(191) NOT NULL,
    `cardNumber` VARCHAR(32) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('VALID', 'EXPIRED', 'SUSPENDED', 'REVOKED') NOT NULL DEFAULT 'VALID',
    `issuedAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `issuedById` VARCHAR(191) NULL,
    `supersededAt` DATETIME(3) NULL,
    `statusReason` TEXT NULL,
    `suspendedAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `snapshot` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `membership_cards_cardNumber_key`(`cardNumber`),
    INDEX `membership_cards_memberId_idx`(`memberId`),
    INDEX `membership_cards_status_expiresAt_idx`(`status`, `expiresAt`),
    UNIQUE INDEX `membership_cards_membershipId_version_key`(`membershipId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `membership_renewals` (
    `id` VARCHAR(191) NOT NULL,
    `memberId` VARCHAR(191) NOT NULL,
    `previousMembershipId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionReason` TEXT NULL,
    `newMembershipId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `membership_renewals_newMembershipId_key`(`newMembershipId`),
    INDEX `membership_renewals_status_requestedAt_idx`(`status`, `requestedAt`),
    INDEX `membership_renewals_memberId_status_idx`(`memberId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `members` ADD CONSTRAINT `members_photoFileId_fkey` FOREIGN KEY (`photoFileId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `membership_requests`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_cards` ADD CONSTRAINT `membership_cards_membershipId_fkey` FOREIGN KEY (`membershipId`) REFERENCES `memberships`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_cards` ADD CONSTRAINT `membership_cards_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_cards` ADD CONSTRAINT `membership_cards_issuedById_fkey` FOREIGN KEY (`issuedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_renewals` ADD CONSTRAINT `membership_renewals_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_renewals` ADD CONSTRAINT `membership_renewals_previousMembershipId_fkey` FOREIGN KEY (`previousMembershipId`) REFERENCES `memberships`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_renewals` ADD CONSTRAINT `membership_renewals_newMembershipId_fkey` FOREIGN KEY (`newMembershipId`) REFERENCES `memberships`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_renewals` ADD CONSTRAINT `membership_renewals_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
