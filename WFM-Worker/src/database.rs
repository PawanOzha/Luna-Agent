use rusqlite::{Connection, Result, params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub email: Option<String>,
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub last_seen_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Conversation {
    pub id: i64,
    pub user_id: i64,
    pub title: String,
    pub model: String,
    pub system_prompt: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub message_count: i32,
    pub is_archived: bool,
    pub is_pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Message {
    pub id: i64,
    pub conversation_id: i64,
    pub role: String, // 'user', 'assistant', 'system'
    pub content: String,
    pub model: Option<String>,
    pub tokens_used: i32,
    pub created_at: String,
    pub metadata: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Session {
    pub id: i64,
    pub user_id: i64,
    pub session_token: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration_seconds: Option<i64>,
    pub metadata: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserEvent {
    pub id: i64,
    pub user_id: i64,
    pub event_type: String,
    pub event_category: Option<String>,
    pub event_data: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSetting {
    pub id: i64,
    pub user_id: i64,
    pub setting_key: String,
    pub setting_value: String,
    pub setting_type: String,
    pub updated_at: String,
}

pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    /// Create a new database connection
    pub fn new(db_path: &str) -> Result<Self> {
        let conn = Connection::open(db_path)?;

        // Enable foreign keys
        conn.execute("PRAGMA foreign_keys = ON", [])?;

        // Initialize schema
        Self::init_schema(&conn)?;

        Ok(Database {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    /// Initialize database schema from schema.sql
    fn init_schema(conn: &Connection) -> Result<()> {
        let schema = include_str!("../schema.sql");
        conn.execute_batch(schema)?;
        println!("[Database] ✅ Schema initialized");
        Ok(())
    }

    // ==================== USER OPERATIONS ====================

    /// Get user by ID
    pub fn get_user(&self, user_id: i64) -> Result<Option<User>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, username, email, display_name, avatar_url, created_at, updated_at, last_seen_at
             FROM users WHERE id = ?"
        )?;

        let user = stmt.query_row(params![user_id], |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                email: row.get(2)?,
                display_name: row.get(3)?,
                avatar_url: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                last_seen_at: row.get(7)?,
            })
        }).optional()?;

        Ok(user)
    }

    /// Get default user (for single-user desktop app)
    pub fn get_default_user(&self) -> Result<User> {
        self.get_user(1)?.ok_or(rusqlite::Error::QueryReturnedNoRows)
    }

    // ==================== CONVERSATION OPERATIONS ====================

    /// Create a new conversation
    pub fn create_conversation(&self, user_id: i64, title: &str, model: &str) -> Result<i64> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO conversations (user_id, title, model) VALUES (?, ?, ?)",
            params![user_id, title, model],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Get all conversations for a user
    pub fn get_conversations(&self, user_id: i64, include_archived: bool) -> Result<Vec<Conversation>> {
        let conn = self.conn.lock().unwrap();

        let query = if include_archived {
            "SELECT id, user_id, title, model, system_prompt, created_at, updated_at,
                    message_count, is_archived, is_pinned
             FROM conversations WHERE user_id = ?
             ORDER BY is_pinned DESC, updated_at DESC"
        } else {
            "SELECT id, user_id, title, model, system_prompt, created_at, updated_at,
                    message_count, is_archived, is_pinned
             FROM conversations WHERE user_id = ? AND is_archived = 0
             ORDER BY is_pinned DESC, updated_at DESC"
        };

        let mut stmt = conn.prepare(query)?;
        let conversations = stmt.query_map(params![user_id], |row| {
            Ok(Conversation {
                id: row.get(0)?,
                user_id: row.get(1)?,
                title: row.get(2)?,
                model: row.get(3)?,
                system_prompt: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                message_count: row.get(7)?,
                is_archived: row.get::<_, i32>(8)? != 0,
                is_pinned: row.get::<_, i32>(9)? != 0,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(conversations)
    }

    /// Get a single conversation by ID
    pub fn get_conversation(&self, conversation_id: i64) -> Result<Option<Conversation>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, user_id, title, model, system_prompt, created_at, updated_at,
                    message_count, is_archived, is_pinned
             FROM conversations WHERE id = ?"
        )?;

        let conversation = stmt.query_row(params![conversation_id], |row| {
            Ok(Conversation {
                id: row.get(0)?,
                user_id: row.get(1)?,
                title: row.get(2)?,
                model: row.get(3)?,
                system_prompt: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                message_count: row.get(7)?,
                is_archived: row.get::<_, i32>(8)? != 0,
                is_pinned: row.get::<_, i32>(9)? != 0,
            })
        }).optional()?;

        Ok(conversation)
    }

    /// Update conversation title
    pub fn update_conversation_title(&self, conversation_id: i64, new_title: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            params![new_title, conversation_id],
        )?;
        Ok(())
    }

    /// Archive/unarchive conversation
    pub fn set_conversation_archived(&self, conversation_id: i64, archived: bool) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE conversations SET is_archived = ? WHERE id = ?",
            params![if archived { 1 } else { 0 }, conversation_id],
        )?;
        Ok(())
    }

    /// Delete conversation and all its messages
    pub fn delete_conversation(&self, conversation_id: i64) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM conversations WHERE id = ?", params![conversation_id])?;
        Ok(())
    }

    // ==================== MESSAGE OPERATIONS ====================

    /// Add a message to a conversation
    pub fn add_message(
        &self,
        conversation_id: i64,
        role: &str,
        content: &str,
        model: Option<&str>,
        tokens_used: i32,
        metadata: Option<&str>,
    ) -> Result<i64> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO messages (conversation_id, role, content, model, tokens_used, metadata)
             VALUES (?, ?, ?, ?, ?, ?)",
            params![conversation_id, role, content, model, tokens_used, metadata],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Get all messages for a conversation
    pub fn get_messages(&self, conversation_id: i64) -> Result<Vec<Message>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, conversation_id, role, content, model, tokens_used, created_at, metadata
             FROM messages WHERE conversation_id = ?
             ORDER BY created_at ASC"
        )?;

        let messages = stmt.query_map(params![conversation_id], |row| {
            Ok(Message {
                id: row.get(0)?,
                conversation_id: row.get(1)?,
                role: row.get(2)?,
                content: row.get(3)?,
                model: row.get(4)?,
                tokens_used: row.get(5)?,
                created_at: row.get(6)?,
                metadata: row.get(7)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(messages)
    }

    /// Get recent messages (last N messages)
    pub fn get_recent_messages(&self, conversation_id: i64, limit: usize) -> Result<Vec<Message>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, conversation_id, role, content, model, tokens_used, created_at, metadata
             FROM messages WHERE conversation_id = ?
             ORDER BY created_at DESC
             LIMIT ?"
        )?;

        let mut messages: Vec<Message> = stmt.query_map(params![conversation_id, limit], |row| {
            Ok(Message {
                id: row.get(0)?,
                conversation_id: row.get(1)?,
                role: row.get(2)?,
                content: row.get(3)?,
                model: row.get(4)?,
                tokens_used: row.get(5)?,
                created_at: row.get(6)?,
                metadata: row.get(7)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        // Reverse to get chronological order
        messages.reverse();
        Ok(messages)
    }

    // ==================== SESSION OPERATIONS ====================

    /// Create a new session
    pub fn create_session(&self, user_id: i64, session_token: &str, metadata: Option<&str>) -> Result<i64> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO sessions (user_id, session_token, metadata) VALUES (?, ?, ?)",
            params![user_id, session_token, metadata],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// End a session
    pub fn end_session(&self, session_id: i64) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE sessions
             SET ended_at = CURRENT_TIMESTAMP,
                 duration_seconds = (julianday(CURRENT_TIMESTAMP) - julianday(started_at)) * 86400
             WHERE id = ?",
            params![session_id],
        )?;
        Ok(())
    }

    // ==================== USER EVENT OPERATIONS ====================

    /// Log a user event
    pub fn log_event(
        &self,
        user_id: i64,
        event_type: &str,
        event_category: Option<&str>,
        event_data: Option<&str>,
    ) -> Result<i64> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO user_events (user_id, event_type, event_category, event_data)
             VALUES (?, ?, ?, ?)",
            params![user_id, event_type, event_category, event_data],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Get user events
    pub fn get_user_events(
        &self,
        user_id: i64,
        event_type: Option<&str>,
        limit: usize,
    ) -> Result<Vec<UserEvent>> {
        let conn = self.conn.lock().unwrap();

        let (query, params_vec): (String, Vec<Box<dyn rusqlite::ToSql>>) = match event_type {
            Some(et) => (
                "SELECT id, user_id, event_type, event_category, event_data, created_at
                 FROM user_events WHERE user_id = ? AND event_type = ?
                 ORDER BY created_at DESC LIMIT ?".to_string(),
                vec![Box::new(user_id), Box::new(et.to_string()), Box::new(limit as i64)],
            ),
            None => (
                "SELECT id, user_id, event_type, event_category, event_data, created_at
                 FROM user_events WHERE user_id = ?
                 ORDER BY created_at DESC LIMIT ?".to_string(),
                vec![Box::new(user_id), Box::new(limit as i64)],
            ),
        };

        let mut stmt = conn.prepare(&query)?;
        let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

        let events = stmt.query_map(params_refs.as_slice(), |row| {
            Ok(UserEvent {
                id: row.get(0)?,
                user_id: row.get(1)?,
                event_type: row.get(2)?,
                event_category: row.get(3)?,
                event_data: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(events)
    }

    // ==================== STATISTICS ====================

    /// Get database statistics
    pub fn get_stats(&self) -> Result<serde_json::Value> {
        let conn = self.conn.lock().unwrap();

        let total_conversations: i64 = conn.query_row(
            "SELECT COUNT(*) FROM conversations",
            [],
            |row| row.get(0),
        )?;

        let total_messages: i64 = conn.query_row(
            "SELECT COUNT(*) FROM messages",
            [],
            |row| row.get(0),
        )?;

        let total_events: i64 = conn.query_row(
            "SELECT COUNT(*) FROM user_events",
            [],
            |row| row.get(0),
        )?;

        Ok(serde_json::json!({
            "total_conversations": total_conversations,
            "total_messages": total_messages,
            "total_events": total_events,
        }))
    }
}
