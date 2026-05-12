---
title: Oracle 存储结构详解
date: 2025-03-15
tags:
  - oracle
  - database
  - storage
---

## Oracle 存储结构概览

Oracle 数据库的存储结构分为**物理存储结构**和**逻辑存储结构**两个层次。

### 物理存储结构

- **PFILE/SPFILE（参数文件）**：存储 Oracle 数据库实例启动时所需要的参数。在数据库运行过程中可以对 SPFILE 文件内容进行修改，不能对 PFILE 进行修改。
- **控制文件**（[[Oracle-控制文件controlfile]]）：记录数据库的物理结构信息
- **Redo Log 文件**：记录所有数据变更，用于恢复
- **参数文件、控制文件、Redo 文件是恢复三要员**

**数据文件**：实际保存数据的文件
- 持久化数据文件：SYSTEM / SYSAUX / 用户数据文件
- 临时数据文件：
  - 临时表空间数据文件
  - UNDO 数据文件（会被自动回收）

**其他重要文件**：
- [[Oracle-Archive Log归档日志]]
- 密码文件（SYS 和 SYSTEM）
- **ALERT 日志**（非常重要！）：记录 ORA 报警、数据库启动基本参数、Checkpoint 切换频率
- TRC/TRM 跟踪文件（面向 Oracle 开发人员）

### 逻辑存储结构

从大到小依次为：

1. **表空间**（[[Oracle-表空间]]）
2. **段**（Segment）
3. **区**（Extent）
4. **块**（Block）

每个表空间可以包含多个数据文件，一个段只能属于一个表空间，但可以跨多个数据文件。

### 相关笔记

- [[Oracle-Physical Storage Structures物理存储结构]]
- [[Oracle-Logical Storage Structures逻辑存储结构]]
