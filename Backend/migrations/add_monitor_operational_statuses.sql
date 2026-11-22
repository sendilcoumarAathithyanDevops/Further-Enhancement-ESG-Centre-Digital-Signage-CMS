
-- Task 3 Enhancement 2
-- Add Sleeping and Updating monitor statuses
-- Run against the intended database after taking a backup.

ALTER TABLE monitors
MODIFY COLUMN status
ENUM(
    'online',
    'offline',
    'maintenance',
    'sleeping',
    'updating'
)
NOT NULL DEFAULT 'offline';
