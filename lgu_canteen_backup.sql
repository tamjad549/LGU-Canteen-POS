-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: lgu_canteen
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned DEFAULT NULL,
  `action` varchar(80) NOT NULL,
  `target` varchar(100) DEFAULT NULL,
  `details` text,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `audit_logs_user_id_foreign` (`user_id`),
  KEY `audit_logs_created_at_index` (`created_at`),
  CONSTRAINT `audit_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (1,1,'user.initial_owner','1','{\"name\":\"Taha Amjad\",\"username\":\"tamjad549\"}','2026-12-09 11:44:12.036'),(2,1,'auth.login','1','{}','2026-12-09 11:50:30.975'),(3,NULL,'setup.demo_seed','development','{}','2026-12-09 12:13:06.755'),(4,1,'auth.login','1','{}','2026-12-09 12:15:20.501'),(5,1,'items.created','9','{\"before\":null,\"after\":{\"name\":\"ROAR\",\"description\":\"energetic drinks\",\"stall_id\":3,\"category_id\":3,\"price\":16000,\"cost\":null,\"active\":true,\"available\":true,\"track_stock\":false,\"sort_order\":30}}','2026-12-09 12:17:43.673'),(6,1,'stock.adjusted','4','{\"quantity\":-50,\"reason\":\"rate update\"}','2026-12-09 13:03:04.181'),(7,1,'shift.open','1','{\"opening_cash\":\"1500\"}','2026-12-09 13:04:30.040'),(8,1,'cash.movement','1','{\"idempotency_key\":\"d10d6c2c-9e0f-4953-bd00-b3ee8f874232\",\"shift_id\":1,\"direction\":\"out\",\"amount\":\"2012\",\"reason\":\"hi\"}','2026-12-09 13:04:58.434');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_entries`
--

DROP TABLE IF EXISTS `cash_entries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_entries` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `shift_id` int unsigned NOT NULL,
  `amount` bigint NOT NULL,
  `kind` varchar(30) NOT NULL,
  `source` varchar(80) NOT NULL,
  `reason` varchar(500) DEFAULT NULL,
  `user_id` int unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `cash_entries_source_unique` (`source`),
  KEY `cash_entries_shift_id_foreign` (`shift_id`),
  KEY `cash_entries_user_id_foreign` (`user_id`),
  CONSTRAINT `cash_entries_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`),
  CONSTRAINT `cash_entries_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_entries`
--

LOCK TABLES `cash_entries` WRITE;
/*!40000 ALTER TABLE `cash_entries` DISABLE KEYS */;
INSERT INTO `cash_entries` VALUES (1,1,-201200,'manual_out','manual:d10d6c2c-9e0f-4953-bd00-b3ee8f874232','hi',1,'2026-12-09 13:04:58.433');
/*!40000 ALTER TABLE `cash_entries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `categories_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES (1,'Snacks',1),(2,'Meals',1),(3,'Drinks',1);
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `collections`
--

DROP TABLE IF EXISTS `collections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `collections` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `idempotency_key` varchar(80) NOT NULL,
  `ticket_id` int unsigned NOT NULL,
  `item_id` int unsigned NOT NULL,
  `qty` int NOT NULL,
  `user_id` int unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `collections_idempotency_key_unique` (`idempotency_key`),
  KEY `collections_ticket_id_foreign` (`ticket_id`),
  KEY `collections_item_id_foreign` (`item_id`),
  KEY `collections_user_id_foreign` (`user_id`),
  CONSTRAINT `collections_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `order_items` (`id`),
  CONSTRAINT `collections_ticket_id_foreign` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`),
  CONSTRAINT `collections_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `collections`
--

LOCK TABLES `collections` WRITE;
/*!40000 ALTER TABLE `collections` DISABLE KEYS */;
/*!40000 ALTER TABLE `collections` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `daily_sequences`
--

DROP TABLE IF EXISTS `daily_sequences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `daily_sequences` (
  `business_date` varchar(10) NOT NULL,
  `last_number` int NOT NULL,
  PRIMARY KEY (`business_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `daily_sequences`
--

LOCK TABLES `daily_sequences` WRITE;
/*!40000 ALTER TABLE `daily_sequences` DISABLE KEYS */;
/*!40000 ALTER TABLE `daily_sequences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `idempotency_key` varchar(80) NOT NULL,
  `category` varchar(100) NOT NULL,
  `kind` enum('operating','food_purchase') NOT NULL,
  `amount` bigint NOT NULL,
  `description` varchar(500) NOT NULL,
  `payee` varchar(120) DEFAULT NULL,
  `funding` varchar(20) NOT NULL,
  `method_id` int unsigned NOT NULL,
  `shift_id` int unsigned DEFAULT NULL,
  `user_id` int unsigned NOT NULL,
  `reversal_of` int unsigned DEFAULT NULL,
  `occurred_at` timestamp(3) NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `expenses_idempotency_key_unique` (`idempotency_key`),
  UNIQUE KEY `expenses_reversal_of_unique` (`reversal_of`),
  KEY `expenses_method_id_foreign` (`method_id`),
  KEY `expenses_shift_id_foreign` (`shift_id`),
  KEY `expenses_user_id_foreign` (`user_id`),
  KEY `expenses_occurred_at_index` (`occurred_at`),
  CONSTRAINT `expenses_method_id_foreign` FOREIGN KEY (`method_id`) REFERENCES `payment_methods` (`id`),
  CONSTRAINT `expenses_reversal_of_foreign` FOREIGN KEY (`reversal_of`) REFERENCES `expenses` (`id`),
  CONSTRAINT `expenses_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`),
  CONSTRAINT `expenses_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `items`
--

DROP TABLE IF EXISTS `items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `stall_id` int unsigned NOT NULL,
  `category_id` int unsigned DEFAULT NULL,
  `price` bigint NOT NULL,
  `cost` bigint DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `available` tinyint(1) NOT NULL DEFAULT '1',
  `track_stock` tinyint(1) NOT NULL DEFAULT '0',
  `stock` int NOT NULL DEFAULT '0',
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `items_stall_id_foreign` (`stall_id`),
  KEY `items_category_id_foreign` (`category_id`),
  CONSTRAINT `items_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`),
  CONSTRAINT `items_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `items`
--

LOCK TABLES `items` WRITE;
/*!40000 ALTER TABLE `items` DISABLE KEYS */;
INSERT INTO `items` VALUES (1,'Potato Samosa',NULL,1,1,5000,2500,1,1,1,100,0,'2026-12-09 12:13:06.216'),(2,'Chicken Samosa',NULL,1,1,8000,4000,1,1,1,60,0,'2026-12-09 12:13:06.216'),(3,'Chicken Biryani',NULL,2,2,30000,18000,1,1,1,80,0,'2026-12-09 12:13:06.216'),(4,'Half Biryani',NULL,2,2,18000,10000,1,1,1,0,0,'2026-12-09 12:13:06.216'),(5,'Milk Tea',NULL,3,3,8000,3500,1,1,0,0,0,'2026-12-09 12:13:06.216'),(6,'Green Tea',NULL,3,3,6000,2000,1,1,0,0,0,'2026-12-09 12:13:06.216'),(7,'Water Bottle',NULL,3,3,6000,4000,1,1,1,100,0,'2026-12-09 12:13:06.216'),(8,'Soft Drink',NULL,3,3,10000,7000,1,1,1,60,0,'2026-12-09 12:13:06.216'),(9,'ROAR','energetic drinks',3,3,16000,NULL,1,1,0,0,30,'2026-12-09 12:17:43.670');
/*!40000 ALTER TABLE `items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `knex_migrations`
--

DROP TABLE IF EXISTS `knex_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `knex_migrations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) DEFAULT NULL,
  `batch` int DEFAULT NULL,
  `migration_time` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `knex_migrations`
--

LOCK TABLES `knex_migrations` WRITE;
/*!40000 ALTER TABLE `knex_migrations` DISABLE KEYS */;
INSERT INTO `knex_migrations` VALUES (1,'001_initial.js',1,'2026-12-09 11:31:57'),(2,'002_sessions.js',1,'2026-12-09 11:31:57'),(3,'003_payment_corrections.js',1,'2026-12-09 11:31:57');
/*!40000 ALTER TABLE `knex_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `knex_migrations_lock`
--

DROP TABLE IF EXISTS `knex_migrations_lock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `knex_migrations_lock` (
  `index` int unsigned NOT NULL AUTO_INCREMENT,
  `is_locked` int DEFAULT NULL,
  PRIMARY KEY (`index`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `knex_migrations_lock`
--

LOCK TABLES `knex_migrations_lock` WRITE;
/*!40000 ALTER TABLE `knex_migrations_lock` DISABLE KEYS */;
INSERT INTO `knex_migrations_lock` VALUES (1,0);
/*!40000 ALTER TABLE `knex_migrations_lock` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int unsigned NOT NULL,
  `item_id` int unsigned NOT NULL,
  `stall_id` int unsigned NOT NULL,
  `name` varchar(120) NOT NULL,
  `stall_name` varchar(100) NOT NULL,
  `qty` int NOT NULL,
  `refunded_qty` int NOT NULL DEFAULT '0',
  `collected_qty` int NOT NULL DEFAULT '0',
  `price` bigint NOT NULL,
  `cost` bigint DEFAULT NULL,
  `gross` bigint NOT NULL,
  `discount` bigint NOT NULL,
  `net` bigint NOT NULL,
  `tax` bigint NOT NULL,
  `total` bigint NOT NULL,
  `refund_net` bigint NOT NULL DEFAULT '0',
  `refund_tax` bigint NOT NULL DEFAULT '0',
  `note` varchar(300) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `order_items_order_id_foreign` (`order_id`),
  KEY `order_items_item_id_foreign` (`item_id`),
  KEY `order_items_stall_id_foreign` (`stall_id`),
  CONSTRAINT `order_items_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`),
  CONSTRAINT `order_items_order_id_foreign` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `order_items_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_items`
--

LOCK TABLES `order_items` WRITE;
/*!40000 ALTER TABLE `order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `public_id` varchar(36) NOT NULL,
  `idempotency_key` varchar(80) NOT NULL,
  `request_hash` varchar(64) NOT NULL,
  `business_date` varchar(10) NOT NULL,
  `token_number` int NOT NULL,
  `order_number` varchar(40) NOT NULL,
  `cashier_id` int unsigned NOT NULL,
  `shift_id` int unsigned NOT NULL,
  `terminal_id` int unsigned NOT NULL,
  `gross` bigint NOT NULL,
  `discount` bigint NOT NULL,
  `net` bigint NOT NULL,
  `tax` bigint NOT NULL,
  `total` bigint NOT NULL,
  `refunded` bigint NOT NULL DEFAULT '0',
  `note` varchar(500) DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `orders_public_id_unique` (`public_id`),
  UNIQUE KEY `orders_idempotency_key_unique` (`idempotency_key`),
  UNIQUE KEY `orders_order_number_unique` (`order_number`),
  UNIQUE KEY `orders_business_date_token_number_unique` (`business_date`,`token_number`),
  KEY `orders_cashier_id_foreign` (`cashier_id`),
  KEY `orders_shift_id_foreign` (`shift_id`),
  KEY `orders_terminal_id_foreign` (`terminal_id`),
  KEY `orders_created_at_index` (`created_at`),
  CONSTRAINT `orders_cashier_id_foreign` FOREIGN KEY (`cashier_id`) REFERENCES `users` (`id`),
  CONSTRAINT `orders_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`),
  CONSTRAINT `orders_terminal_id_foreign` FOREIGN KEY (`terminal_id`) REFERENCES `terminals` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_corrections`
--

DROP TABLE IF EXISTS `payment_corrections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_corrections` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `idempotency_key` varchar(80) NOT NULL,
  `payment_id` int unsigned NOT NULL,
  `user_id` int unsigned NOT NULL,
  `old_method_id` int unsigned NOT NULL,
  `old_method_name` varchar(80) NOT NULL,
  `new_method_id` int unsigned NOT NULL,
  `new_method_name` varchar(80) NOT NULL,
  `amount` bigint NOT NULL,
  `reason` varchar(500) NOT NULL,
  `original_details` text NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_corrections_idempotency_key_unique` (`idempotency_key`),
  KEY `payment_corrections_payment_id_foreign` (`payment_id`),
  KEY `payment_corrections_user_id_foreign` (`user_id`),
  KEY `payment_corrections_old_method_id_foreign` (`old_method_id`),
  KEY `payment_corrections_new_method_id_foreign` (`new_method_id`),
  CONSTRAINT `payment_corrections_new_method_id_foreign` FOREIGN KEY (`new_method_id`) REFERENCES `payment_methods` (`id`),
  CONSTRAINT `payment_corrections_old_method_id_foreign` FOREIGN KEY (`old_method_id`) REFERENCES `payment_methods` (`id`),
  CONSTRAINT `payment_corrections_payment_id_foreign` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`),
  CONSTRAINT `payment_corrections_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_corrections`
--

LOCK TABLES `payment_corrections` WRITE;
/*!40000 ALTER TABLE `payment_corrections` DISABLE KEYS */;
/*!40000 ALTER TABLE `payment_corrections` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_methods`
--

DROP TABLE IF EXISTS `payment_methods`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_methods` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  `is_cash` tinyint(1) NOT NULL DEFAULT '0',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_methods_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_methods`
--

LOCK TABLES `payment_methods` WRITE;
/*!40000 ALTER TABLE `payment_methods` DISABLE KEYS */;
INSERT INTO `payment_methods` VALUES (1,'Cash',1,1,'2026-12-09 11:31:57.144'),(2,'Easypaisa',0,1,'2026-12-09 11:31:57.144'),(3,'JazzCash',0,1,'2026-12-09 11:31:57.144'),(4,'Bank Transfer',0,1,'2026-12-09 11:31:57.144');
/*!40000 ALTER TABLE `payment_methods` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int unsigned NOT NULL,
  `method_id` int unsigned NOT NULL,
  `method_name` varchar(80) NOT NULL,
  `is_cash` tinyint(1) NOT NULL,
  `amount` bigint NOT NULL,
  `tendered` bigint NOT NULL,
  `change_given` bigint NOT NULL,
  `reference` varchar(120) DEFAULT NULL,
  `note` varchar(300) DEFAULT NULL,
  `cashier_id` int unsigned NOT NULL,
  `shift_id` int unsigned NOT NULL,
  `confirmation` varchar(40) NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payments_order_id_unique` (`order_id`),
  KEY `payments_method_id_foreign` (`method_id`),
  KEY `payments_cashier_id_foreign` (`cashier_id`),
  KEY `payments_shift_id_foreign` (`shift_id`),
  KEY `payments_created_at_index` (`created_at`),
  CONSTRAINT `payments_cashier_id_foreign` FOREIGN KEY (`cashier_id`) REFERENCES `users` (`id`),
  CONSTRAINT `payments_method_id_foreign` FOREIGN KEY (`method_id`) REFERENCES `payment_methods` (`id`),
  CONSTRAINT `payments_order_id_foreign` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `payments_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `print_attempts`
--

DROP TABLE IF EXISTS `print_attempts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `print_attempts` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `job_id` int unsigned NOT NULL,
  `status` varchar(30) NOT NULL,
  `detail` varchar(500) DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `print_attempts_job_id_foreign` (`job_id`),
  CONSTRAINT `print_attempts_job_id_foreign` FOREIGN KEY (`job_id`) REFERENCES `print_jobs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `print_attempts`
--

LOCK TABLES `print_attempts` WRITE;
/*!40000 ALTER TABLE `print_attempts` DISABLE KEYS */;
/*!40000 ALTER TABLE `print_attempts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `print_jobs`
--

DROP TABLE IF EXISTS `print_jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `print_jobs` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int unsigned DEFAULT NULL,
  `printer_id` int unsigned NOT NULL,
  `agent_id` int unsigned NOT NULL,
  `receipt_type` varchar(20) NOT NULL,
  `stall_id` int unsigned DEFAULT NULL,
  `status` enum('queued','processing','submitted','failed','uncertain') NOT NULL DEFAULT 'queued',
  `reprint` tinyint(1) NOT NULL DEFAULT '0',
  `reason` varchar(300) DEFAULT NULL,
  `payload` text NOT NULL,
  `lease` varchar(36) DEFAULT NULL,
  `claimed_at` timestamp(3) NULL DEFAULT NULL,
  `completed_at` timestamp(3) NULL DEFAULT NULL,
  `error` varchar(500) DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `print_jobs_order_id_foreign` (`order_id`),
  KEY `print_jobs_printer_id_foreign` (`printer_id`),
  KEY `print_jobs_stall_id_foreign` (`stall_id`),
  KEY `print_jobs_agent_id_status_index` (`agent_id`,`status`),
  CONSTRAINT `print_jobs_agent_id_foreign` FOREIGN KEY (`agent_id`) REFERENCES `printer_agents` (`id`),
  CONSTRAINT `print_jobs_order_id_foreign` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `print_jobs_printer_id_foreign` FOREIGN KEY (`printer_id`) REFERENCES `printers` (`id`),
  CONSTRAINT `print_jobs_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `print_jobs`
--

LOCK TABLES `print_jobs` WRITE;
/*!40000 ALTER TABLE `print_jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `print_jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `printer_agents`
--

DROP TABLE IF EXISTS `printer_agents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `printer_agents` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `heartbeat_at` timestamp(3) NULL DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `printer_agents_token_hash_unique` (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `printer_agents`
--

LOCK TABLES `printer_agents` WRITE;
/*!40000 ALTER TABLE `printer_agents` DISABLE KEYS */;
/*!40000 ALTER TABLE `printer_agents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `printers`
--

DROP TABLE IF EXISTS `printers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `printers` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `agent_id` int unsigned NOT NULL,
  `terminal_id` int unsigned NOT NULL,
  `receipt_type` enum('all','customer','stall') NOT NULL DEFAULT 'all',
  `stall_id` int unsigned DEFAULT NULL,
  `destination` varchar(100) NOT NULL,
  `width` int NOT NULL DEFAULT '80',
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `printers_agent_id_foreign` (`agent_id`),
  KEY `printers_terminal_id_foreign` (`terminal_id`),
  KEY `printers_stall_id_foreign` (`stall_id`),
  CONSTRAINT `printers_agent_id_foreign` FOREIGN KEY (`agent_id`) REFERENCES `printer_agents` (`id`),
  CONSTRAINT `printers_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`),
  CONSTRAINT `printers_terminal_id_foreign` FOREIGN KEY (`terminal_id`) REFERENCES `terminals` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `printers`
--

LOCK TABLES `printers` WRITE;
/*!40000 ALTER TABLE `printers` DISABLE KEYS */;
/*!40000 ALTER TABLE `printers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refund_items`
--

DROP TABLE IF EXISTS `refund_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refund_items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `refund_id` int unsigned NOT NULL,
  `order_item_id` int unsigned NOT NULL,
  `qty` int NOT NULL,
  `net` bigint NOT NULL,
  `tax` bigint NOT NULL,
  `cost_reversed` bigint NOT NULL DEFAULT '0',
  `restocked` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `refund_items_refund_id_foreign` (`refund_id`),
  KEY `refund_items_order_item_id_foreign` (`order_item_id`),
  CONSTRAINT `refund_items_order_item_id_foreign` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`id`),
  CONSTRAINT `refund_items_refund_id_foreign` FOREIGN KEY (`refund_id`) REFERENCES `refunds` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refund_items`
--

LOCK TABLES `refund_items` WRITE;
/*!40000 ALTER TABLE `refund_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `refund_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refunds`
--

DROP TABLE IF EXISTS `refunds`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refunds` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `idempotency_key` varchar(80) NOT NULL,
  `order_id` int unsigned NOT NULL,
  `payment_id` int unsigned NOT NULL,
  `method_id` int unsigned NOT NULL,
  `method_name` varchar(80) NOT NULL,
  `is_cash` tinyint(1) NOT NULL,
  `user_id` int unsigned NOT NULL,
  `shift_id` int unsigned DEFAULT NULL,
  `amount` bigint NOT NULL,
  `net` bigint NOT NULL,
  `tax` bigint NOT NULL,
  `reason` varchar(500) NOT NULL,
  `reference` varchar(120) DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `refunds_idempotency_key_unique` (`idempotency_key`),
  KEY `refunds_order_id_foreign` (`order_id`),
  KEY `refunds_payment_id_foreign` (`payment_id`),
  KEY `refunds_method_id_foreign` (`method_id`),
  KEY `refunds_user_id_foreign` (`user_id`),
  KEY `refunds_shift_id_foreign` (`shift_id`),
  KEY `refunds_created_at_index` (`created_at`),
  CONSTRAINT `refunds_method_id_foreign` FOREIGN KEY (`method_id`) REFERENCES `payment_methods` (`id`),
  CONSTRAINT `refunds_order_id_foreign` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `refunds_payment_id_foreign` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`),
  CONSTRAINT `refunds_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `shifts` (`id`),
  CONSTRAINT `refunds_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refunds`
--

LOCK TABLES `refunds` WRITE;
/*!40000 ALTER TABLE `refunds` DISABLE KEYS */;
/*!40000 ALTER TABLE `refunds` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `sid` varchar(255) NOT NULL,
  `sess` json NOT NULL,
  `expired` datetime NOT NULL,
  PRIMARY KEY (`sid`),
  KEY `sessions_expired_index` (`expired`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
INSERT INTO `sessions` VALUES ('iPFa-cvCLj5xt_rbNPDJxf8ObqDAaWLZ','{\"csrf\": \"4d355584f334c0820f2ac1ebd52ac84c89f5e285aa58be0e\", \"cookie\": {\"path\": \"/\", \"secure\": false, \"expires\": \"2026-12-09T19:49:58.456Z\", \"httpOnly\": true, \"sameSite\": \"lax\", \"originalMaxAge\": 28800000}}','2026-12-09 19:49:58'),('Ql3HpO9wX6sBrGgolF50LVkSLNU5qjSz','{\"csrf\": \"fbe99b3b2bbbafc4ab923b0dca29d1381b0b41e9818b351f\", \"cookie\": {\"path\": \"/\", \"secure\": false, \"expires\": \"2026-12-09T20:15:20.503Z\", \"httpOnly\": true, \"sameSite\": \"lax\", \"originalMaxAge\": 28800000}, \"userId\": 1, \"version\": 1}','2026-12-09 20:17:43'),('Vx4O3RuFaOVH6INEhDWcd4zF_2KyR9Tw','{\"csrf\": \"86cb90e88550bed742fce5b938fd5637ab09c132180c93c4\", \"cookie\": {\"path\": \"/\", \"secure\": false, \"expires\": \"2026-12-09T19:50:30.978Z\", \"httpOnly\": true, \"sameSite\": \"lax\", \"originalMaxAge\": 28800000}, \"userId\": 1, \"version\": 1}','2026-12-09 21:05:14');
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `key` varchar(80) NOT NULL,
  `value` text NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES ('business_name','LGU Canteen POS'),('cashier_discount_percent','0'),('collection_mode','paper'),('paper_width','80'),('print_customer','true'),('print_stalls','true'),('receipt_footer','Present each stall slip to collect your food.'),('tax_percent','0');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shifts`
--

DROP TABLE IF EXISTS `shifts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shifts` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `open_cashier` int unsigned DEFAULT NULL,
  `opening_cash` bigint NOT NULL,
  `expected_cash` bigint DEFAULT NULL,
  `counted_cash` bigint DEFAULT NULL,
  `difference` bigint DEFAULT NULL,
  `note` text,
  `closed_at` timestamp(3) NULL DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `shifts_open_cashier_unique` (`open_cashier`),
  KEY `shifts_user_id_created_at_index` (`user_id`,`created_at`),
  CONSTRAINT `shifts_open_cashier_foreign` FOREIGN KEY (`open_cashier`) REFERENCES `users` (`id`),
  CONSTRAINT `shifts_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shifts`
--

LOCK TABLES `shifts` WRITE;
/*!40000 ALTER TABLE `shifts` DISABLE KEYS */;
INSERT INTO `shifts` VALUES (1,1,1,150000,NULL,NULL,NULL,NULL,NULL,'2026-12-09 13:04:30.036');
/*!40000 ALTER TABLE `shifts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stalls`
--

DROP TABLE IF EXISTS `stalls`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stalls` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `stalls_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stalls`
--

LOCK TABLES `stalls` WRITE;
/*!40000 ALTER TABLE `stalls` DISABLE KEYS */;
INSERT INTO `stalls` VALUES (1,'Samosa',1,'2026-12-09 12:13:06.203'),(2,'Biryani',1,'2026-12-09 12:13:06.206'),(3,'Tea & Drinks',1,'2026-12-09 12:13:06.209');
/*!40000 ALTER TABLE `stalls` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_movements`
--

DROP TABLE IF EXISTS `stock_movements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_movements` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `item_id` int unsigned NOT NULL,
  `quantity` int NOT NULL,
  `reason` varchar(300) NOT NULL,
  `user_id` int unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `stock_movements_item_id_foreign` (`item_id`),
  KEY `stock_movements_user_id_foreign` (`user_id`),
  CONSTRAINT `stock_movements_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`),
  CONSTRAINT `stock_movements_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_movements`
--

LOCK TABLES `stock_movements` WRITE;
/*!40000 ALTER TABLE `stock_movements` DISABLE KEYS */;
INSERT INTO `stock_movements` VALUES (1,4,-50,'rate update',1,'2026-12-09 13:03:04.177');
/*!40000 ALTER TABLE `stock_movements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `terminals`
--

DROP TABLE IF EXISTS `terminals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `terminals` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `terminals_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `terminals`
--

LOCK TABLES `terminals` WRITE;
/*!40000 ALTER TABLE `terminals` DISABLE KEYS */;
INSERT INTO `terminals` VALUES (1,'Main counter',1);
/*!40000 ALTER TABLE `terminals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tickets`
--

DROP TABLE IF EXISTS `tickets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tickets` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `reference` varchar(32) NOT NULL,
  `order_id` int unsigned NOT NULL,
  `stall_id` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tickets_reference_unique` (`reference`),
  UNIQUE KEY `tickets_order_id_stall_id_unique` (`order_id`,`stall_id`),
  KEY `tickets_stall_id_foreign` (`stall_id`),
  CONSTRAINT `tickets_order_id_foreign` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `tickets_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tickets`
--

LOCK TABLES `tickets` WRITE;
/*!40000 ALTER TABLE `tickets` DISABLE KEYS */;
/*!40000 ALTER TABLE `tickets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_stalls`
--

DROP TABLE IF EXISTS `user_stalls`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_stalls` (
  `user_id` int unsigned NOT NULL,
  `stall_id` int unsigned NOT NULL,
  PRIMARY KEY (`user_id`,`stall_id`),
  KEY `user_stalls_stall_id_foreign` (`stall_id`),
  CONSTRAINT `user_stalls_stall_id_foreign` FOREIGN KEY (`stall_id`) REFERENCES `stalls` (`id`),
  CONSTRAINT `user_stalls_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_stalls`
--

LOCK TABLES `user_stalls` WRITE;
/*!40000 ALTER TABLE `user_stalls` DISABLE KEYS */;
INSERT INTO `user_stalls` VALUES (3,1);
/*!40000 ALTER TABLE `user_stalls` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `username` varchar(80) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('OWNER','CASHIER','STALL') NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `session_version` int NOT NULL DEFAULT '1',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_username_unique` (`username`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Taha Amjad','tamjad549','$2b$12$mKiu1tp/RY0iL84AIBo/feCZiqrYjdp412esTpTwSAR.VdhQhDWpa','OWNER',1,1,'2026-12-09 11:44:12.022'),(2,'Demo Cashier','demo.cashier','$2b$12$bWFG3fR0cF4eYVrpSaTu0emm8N2H7Luyr/prHRBPZuh04ANPzSCZ.','CASHIER',1,1,'2026-12-09 12:13:06.753'),(3,'Demo Samosa Operator','demo.stall','$2b$12$bWFG3fR0cF4eYVrpSaTu0emm8N2H7Luyr/prHRBPZuh04ANPzSCZ.','STALL',1,1,'2026-12-09 12:13:06.754');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-09 21:28:46
