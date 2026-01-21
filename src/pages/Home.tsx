import { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Search,
  Loader2,
  Upload,
  FileText,
  Trash2,
  MessageSquare,
  Database,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// =============================================================================
// TypeScript Interfaces (from actual tested agent response)
// =============================================================================

interface Source {
  document: string
  page: string
  relevance: string
}

interface AgentResult {
  answer: string
  sources: Source[]
  confidence: number
  information_found: boolean
}

interface AgentResponse {
  status: 'success' | 'error'
  result: AgentResult
  metadata?: {
    agent_name?: string
    timestamp?: string
  }
}

interface Message {
  id: string
  type: 'user' | 'agent'
  content: string
  timestamp: string
  sources?: Source[]
  confidence?: number
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  timestamp: string
}

interface UploadedDocument {
  file_name: string
  status: 'processing' | 'indexed' | 'error'
  upload_time: string
}

// =============================================================================
// Configuration
// =============================================================================

const AGENT_ID = '697126ecd6d0dcaec1118b49'
const RAG_ID = '697126ae42263af0ef9d45a9'
const RAG_API_URL = `https://rag-prod.studio.lyzr.ai/v2/rag/${RAG_ID}/ingest`
const LYZR_API_KEY = import.meta.env.VITE_LYZR_API_KEY || ''

// =============================================================================
// Helper Functions
// =============================================================================

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString()
}

// =============================================================================
// Component: Source Citation Badge
// =============================================================================

function SourceCitation({ source, index }: { source: Source; index: number }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="inline-block mr-2 mb-2">
      <Badge
        variant="outline"
        className="cursor-pointer hover:bg-blue-50 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <FileText className="w-3 h-3 mr-1" />
        {source.document} - p.{source.page}
        {expanded ? (
          <ChevronUp className="w-3 h-3 ml-1" />
        ) : (
          <ChevronDown className="w-3 h-3 ml-1" />
        )}
      </Badge>
      {expanded && (
        <div className="mt-1 p-2 bg-gray-50 rounded text-xs text-gray-600 max-w-xs">
          {source.relevance}
        </div>
      )}
    </div>
  )
}

// =============================================================================
// Component: Chat Message
// =============================================================================

function ChatMessage({ message }: { message: Message }) {
  if (message.type === 'user') {
    return (
      <div className="flex justify-end mb-4">
        <div className="bg-blue-600 text-white rounded-lg px-4 py-3 max-w-2xl">
          <p className="text-sm">{message.content}</p>
          <p className="text-xs text-blue-200 mt-1">
            {formatTimestamp(message.timestamp)}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex justify-start mb-4">
      <Card className="max-w-3xl shadow-sm">
        <CardContent className="p-4">
          <p className="text-sm text-gray-800 leading-relaxed mb-3">
            {message.content}
          </p>

          {message.sources && message.sources.length > 0 && (
            <div className="mt-3 pt-3 border-t">
              <p className="text-xs font-semibold text-gray-600 mb-2">Sources:</p>
              <div className="flex flex-wrap">
                {message.sources.map((source, i) => (
                  <SourceCitation key={i} source={source} index={i} />
                ))}
              </div>
            </div>
          )}

          {message.confidence !== undefined && (
            <div className="mt-2 flex items-center text-xs text-gray-500">
              <div className="w-24 bg-gray-200 rounded-full h-1.5 mr-2">
                <div
                  className="bg-green-500 h-1.5 rounded-full"
                  style={{ width: `${message.confidence * 100}%` }}
                />
              </div>
              <span>{Math.round(message.confidence * 100)}% confidence</span>
            </div>
          )}

          <p className="text-xs text-gray-400 mt-2">
            {formatTimestamp(message.timestamp)}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

// =============================================================================
// Component: Chat Interface
// =============================================================================

function ChatInterface({
  messages,
  loading,
  onSendMessage,
}: {
  messages: Message[]
  loading: boolean
  onSendMessage: (message: string) => void
}) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (input.trim() && !loading) {
      onSendMessage(input.trim())
      setInput('')
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages Area */}
      <ScrollArea className="flex-1 p-6" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <MessageSquare className="w-16 h-16 text-gray-300 mb-4" />
            <h3 className="text-lg font-semibold text-gray-600 mb-2">
              Start by asking a question
            </h3>
            <p className="text-sm text-gray-500 max-w-md">
              Ask anything about your uploaded documents. I'll search through
              them and provide answers with source citations.
            </p>
          </div>
        ) : (
          <div>
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            {loading && (
              <div className="flex justify-start mb-4">
                <Card className="max-w-md shadow-sm">
                  <CardContent className="p-4 flex items-center">
                    <Loader2 className="w-4 h-4 animate-spin mr-2 text-blue-600" />
                    <span className="text-sm text-gray-600">Searching documents...</span>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </ScrollArea>

      {/* Input Area */}
      <div className="border-t bg-white p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your documents..."
              className="pl-10 pr-4 py-2 text-base"
              disabled={loading}
            />
          </div>
          <Button type="submit" disabled={loading || !input.trim()} className="bg-blue-600 hover:bg-blue-700">
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              'Search'
            )}
          </Button>
        </form>
      </div>
    </div>
  )
}

// =============================================================================
// Component: Knowledge Base Management
// =============================================================================

function KnowledgeBaseManager({
  documents,
  onUpload,
  onDelete,
  uploading,
}: {
  documents: UploadedDocument[]
  onUpload: (files: File[]) => void
  onDelete: (fileName: string) => void
  uploading: boolean
}) {
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = Array.from(e.dataTransfer.files).filter(
      (f) => f.type === 'application/pdf'
    )
    if (files.length > 0) {
      onUpload(files)
    }
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files)
      onUpload(files)
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Upload Area */}
      <div
        className={cn(
          'border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer',
          dragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 hover:border-gray-400'
        )}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          multiple
          className="hidden"
          onChange={handleFileInput}
        />
        <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
        <h3 className="text-lg font-semibold text-gray-700 mb-2">
          Upload PDF Documents
        </h3>
        <p className="text-sm text-gray-500 mb-4">
          Drag and drop PDF files here, or click to browse
        </p>
        {uploading && (
          <div className="flex items-center justify-center text-blue-600">
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
            <span className="text-sm">Uploading and indexing...</span>
          </div>
        )}
      </div>

      {/* Document List */}
      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Uploaded Documents ({documents.length})
        </h3>
        {documents.length === 0 ? (
          <Card className="bg-gray-50">
            <CardContent className="p-6 text-center">
              <Database className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-sm text-gray-500">
                No documents uploaded yet. Upload PDFs to start searching.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {documents.map((doc) => (
              <Card key={doc.file_name} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center flex-1">
                    <FileText className="w-5 h-5 text-blue-600 mr-3" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-800">
                        {doc.file_name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatTimestamp(doc.upload_time)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {doc.status === 'processing' && (
                      <Badge variant="outline" className="text-yellow-600 border-yellow-600">
                        <Loader2 className="w-3 h-3 animate-spin mr-1" />
                        Processing
                      </Badge>
                    )}
                    {doc.status === 'indexed' && (
                      <Badge variant="outline" className="text-green-600 border-green-600">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Indexed
                      </Badge>
                    )}
                    {doc.status === 'error' && (
                      <Badge variant="outline" className="text-red-600 border-red-600">
                        <AlertCircle className="w-3 h-3 mr-1" />
                        Error
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(doc.file_name)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// =============================================================================
// Component: Conversation History
// =============================================================================

function ConversationHistory({
  conversations,
  onSelectConversation,
  onDeleteConversation,
}: {
  conversations: Conversation[]
  onSelectConversation: (conv: Conversation) => void
  onDeleteConversation: (id: string) => void
}) {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredConversations = conversations.filter((conv) =>
    conv.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="p-6 space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search conversations..."
          className="pl-10"
        />
      </div>

      {/* Conversations List */}
      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Past Conversations ({filteredConversations.length})
        </h3>
        {filteredConversations.length === 0 ? (
          <Card className="bg-gray-50">
            <CardContent className="p-6 text-center">
              <Clock className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-sm text-gray-500">
                {searchQuery
                  ? 'No conversations found'
                  : 'No conversation history yet. Start chatting to build your history.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {filteredConversations.map((conv) => (
              <Card
                key={conv.id}
                className="hover:shadow-md transition-shadow cursor-pointer"
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div
                      className="flex-1 cursor-pointer"
                      onClick={() => onSelectConversation(conv)}
                    >
                      <h4 className="text-sm font-semibold text-gray-800 mb-1">
                        {conv.title}
                      </h4>
                      <p className="text-xs text-gray-500 mb-2">
                        {conv.messages.length} messages • {formatTimestamp(conv.timestamp)}
                      </p>
                      <p className="text-xs text-gray-600 line-clamp-2">
                        {conv.messages[conv.messages.length - 1]?.content}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteConversation(conv.id)
                      }}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50 ml-2"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// =============================================================================
// Main Component: Home
// =============================================================================

export default function Home() {
  const [activeTab, setActiveTab] = useState('chat')
  const [messages, setMessages] = useState<Message[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [documents, setDocuments] = useState<UploadedDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)

  // Load data from localStorage on mount
  useEffect(() => {
    const savedConversations = localStorage.getItem('knowledgeSearchConversations')
    if (savedConversations) {
      setConversations(JSON.parse(savedConversations))
    }

    const savedDocuments = localStorage.getItem('knowledgeSearchDocuments')
    if (savedDocuments) {
      setDocuments(JSON.parse(savedDocuments))
    }
  }, [])

  // Save conversations to localStorage
  const saveConversations = useCallback((convs: Conversation[]) => {
    setConversations(convs)
    localStorage.setItem('knowledgeSearchConversations', JSON.stringify(convs))
  }, [])

  // Save documents to localStorage
  const saveDocuments = useCallback((docs: UploadedDocument[]) => {
    setDocuments(docs)
    localStorage.setItem('knowledgeSearchDocuments', JSON.stringify(docs))
  }, [])

  // Handle sending a message
  const handleSendMessage = async (content: string) => {
    const userMessage: Message = {
      id: generateId(),
      type: 'user',
      content,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    setLoading(true)

    try {
      const result = await callAIAgent(content, AGENT_ID)

      if (result.success && result.response.status === 'success') {
        const agentResult = result.response.result as AgentResult

        const agentMessage: Message = {
          id: generateId(),
          type: 'agent',
          content: agentResult.answer,
          timestamp: new Date().toISOString(),
          sources: agentResult.sources,
          confidence: agentResult.confidence,
        }

        setMessages((prev) => {
          const updatedMessages = [...prev, agentMessage]

          // Save or update conversation
          const convTitle = content.substring(0, 50) + (content.length > 50 ? '...' : '')
          if (currentConversationId) {
            // Update existing conversation
            const updatedConvs = conversations.map((c) =>
              c.id === currentConversationId
                ? { ...c, messages: updatedMessages, timestamp: new Date().toISOString() }
                : c
            )
            saveConversations(updatedConvs)
          } else {
            // Create new conversation
            const newConvId = generateId()
            setCurrentConversationId(newConvId)
            const newConv: Conversation = {
              id: newConvId,
              title: convTitle,
              messages: updatedMessages,
              timestamp: new Date().toISOString(),
            }
            saveConversations([newConv, ...conversations])
          }

          return updatedMessages
        })
      } else {
        // Error handling
        const errorMessage: Message = {
          id: generateId(),
          type: 'agent',
          content: result.response.message || 'Sorry, I encountered an error processing your request.',
          timestamp: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, errorMessage])
      }
    } catch (error) {
      const errorMessage: Message = {
        id: generateId(),
        type: 'agent',
        content: 'Network error. Please try again.',
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  // Handle file upload to RAG
  const handleUpload = async (files: File[]) => {
    setUploading(true)

    try {
      const formData = new FormData()
      files.forEach((file) => {
        formData.append('files', file)
      })

      const response = await fetch(RAG_API_URL, {
        method: 'POST',
        headers: {
          'x-api-key': LYZR_API_KEY,
        },
        body: formData,
      })

      if (response.ok) {
        const newDocs: UploadedDocument[] = files.map((file) => ({
          file_name: file.name,
          status: 'indexed',
          upload_time: new Date().toISOString(),
        }))
        saveDocuments([...documents, ...newDocs])
      } else {
        const failedDocs: UploadedDocument[] = files.map((file) => ({
          file_name: file.name,
          status: 'error',
          upload_time: new Date().toISOString(),
        }))
        saveDocuments([...documents, ...failedDocs])
      }
    } catch (error) {
      const failedDocs: UploadedDocument[] = files.map((file) => ({
        file_name: file.name,
        status: 'error',
        upload_time: new Date().toISOString(),
      }))
      saveDocuments([...documents, ...failedDocs])
    } finally {
      setUploading(false)
    }
  }

  // Handle document deletion
  const handleDeleteDocument = (fileName: string) => {
    saveDocuments(documents.filter((d) => d.file_name !== fileName))
  }

  // Handle conversation selection
  const handleSelectConversation = (conv: Conversation) => {
    setMessages(conv.messages)
    setCurrentConversationId(conv.id)
    setActiveTab('chat')
  }

  // Handle conversation deletion
  const handleDeleteConversation = (id: string) => {
    saveConversations(conversations.filter((c) => c.id !== id))
    if (currentConversationId === id) {
      setMessages([])
      setCurrentConversationId(null)
    }
  }

  // Start new conversation
  const handleNewConversation = () => {
    setMessages([])
    setCurrentConversationId(null)
    setActiveTab('chat')
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-blue-900 text-white flex flex-col">
        <div className="p-6">
          <h1 className="text-xl font-bold mb-2">Knowledge Search</h1>
          <p className="text-xs text-blue-200">AI-Powered Document Search</p>
        </div>

        <Separator className="bg-blue-700" />

        <nav className="flex-1 p-4">
          <Button
            variant="ghost"
            className={cn(
              'w-full justify-start mb-2 text-white hover:bg-blue-800',
              activeTab === 'chat' && 'bg-blue-800'
            )}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            Chat
          </Button>
          <Button
            variant="ghost"
            className={cn(
              'w-full justify-start mb-2 text-white hover:bg-blue-800',
              activeTab === 'knowledge' && 'bg-blue-800'
            )}
            onClick={() => setActiveTab('knowledge')}
          >
            <Database className="w-4 h-4 mr-2" />
            Knowledge Base
          </Button>
          <Button
            variant="ghost"
            className={cn(
              'w-full justify-start mb-2 text-white hover:bg-blue-800',
              activeTab === 'history' && 'bg-blue-800'
            )}
            onClick={() => setActiveTab('history')}
          >
            <Clock className="w-4 h-4 mr-2" />
            History
          </Button>
        </nav>

        <div className="p-4">
          <Button
            variant="outline"
            className="w-full bg-blue-800 text-white border-blue-700 hover:bg-blue-700"
            onClick={handleNewConversation}
          >
            + New Chat
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-white border-b px-6 py-4">
          <h2 className="text-xl font-semibold text-gray-800">
            {activeTab === 'chat' && 'Chat Interface'}
            {activeTab === 'knowledge' && 'Knowledge Base Management'}
            {activeTab === 'history' && 'Conversation History'}
          </h2>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-hidden">
          {activeTab === 'chat' && (
            <ChatInterface
              messages={messages}
              loading={loading}
              onSendMessage={handleSendMessage}
            />
          )}
          {activeTab === 'knowledge' && (
            <ScrollArea className="h-full">
              <KnowledgeBaseManager
                documents={documents}
                onUpload={handleUpload}
                onDelete={handleDeleteDocument}
                uploading={uploading}
              />
            </ScrollArea>
          )}
          {activeTab === 'history' && (
            <ScrollArea className="h-full">
              <ConversationHistory
                conversations={conversations}
                onSelectConversation={handleSelectConversation}
                onDeleteConversation={handleDeleteConversation}
              />
            </ScrollArea>
          )}
        </div>
      </div>
    </div>
  )
}
