import type { Chapter, Part } from "./types";

const c = (id: number, title: string): Chapter => ({
  id,
  title,
  status: "not-started",
});

export const parts: Part[] = [
  {
    id: "virtualization",
    name: "Virtualization",
    chapters: [
      c(4, "Processes"),
      c(5, "Process API"),
      c(6, "Limited Direct Execution"),
      c(7, "CPU Scheduling"),
      c(8, "Multi-level Feedback"),
      c(9, "Lottery Scheduling"),
      c(10, "Multiprocessor Scheduling (Advanced)"),
      c(13, "Address Spaces"),
      c(14, "Memory API"),
      c(15, "Address Translation"),
      c(16, "Segmentation"),
      c(17, "Free Space Management"),
      c(18, "Introduction to Paging"),
      c(19, "Translation Lookaside Buffers"),
      c(20, "Advanced Page Tables"),
      c(21, "Swapping: Mechanisms"),
      c(22, "Swapping: Policies"),
      c(23, "Complete VM Systems"),
    ],
  },
  {
    id: "concurrency",
    name: "Concurrency",
    chapters: [
      c(26, "Concurrency and Threads"),
      c(27, "Thread API"),
      c(28, "Locks"),
      c(29, "Locked Data Structures"),
      c(30, "Condition Variables"),
      c(31, "Semaphores"),
      c(32, "Concurrency Bugs"),
      c(33, "Event-based Concurrency"),
    ],
  },
  {
    id: "persistence",
    name: "Persistence",
    chapters: [
      c(36, "I/O Devices"),
      c(37, "Hard Disk Drives"),
      c(38, "Redundant Disk Arrays (RAID)"),
      c(39, "Files and Directories"),
      c(40, "File System Implementation"),
      c(41, "Fast File System (FFS)"),
      c(42, "FSCK and Journaling"),
      c(43, "Log-structured File System"),
      c(44, "Flash-based SSDs"),
      c(45, "Data Integrity and Protection"),
    ],
  },
  {
    id: "distributed",
    name: "Distributed Systems",
    chapters: [
      c(48, "Distributed Systems"),
      c(49, "Network File System (NFS)"),
      c(50, "Andrew File System (AFS)"),
    ],
  },
  {
    id: "security",
    name: "Security",
    chapters: [
      c(53, "Introduction to Security"),
      c(54, "Authentication"),
      c(55, "Access Control"),
      c(56, "Cryptography"),
    ],
  },
];
