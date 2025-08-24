import React, { useState, useEffect, useRef } from 'react';
import { marked } from 'marked';
import './App.css';
import './search-animations.css';
import './unified-search.css';

// Configure marked for better HTML and markdown handling
marked.setOptions({
  async: false,
  breaks: true, // Enable line breaks
  gfm: true, // Enable GitHub flavored markdown
  pedantic: false, // Don't conform to original markdown.pl
});

// HTML escape function for safe rendering
const escapeHtml = (text: string): string => {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
};

// Configure renderer for better handling of specific elements
const renderer = new marked.Renderer();

// Improve code block rendering
renderer.code = function({ text, lang, escaped }: { text: string; lang?: string; escaped?: boolean }) {
  const validLanguage = lang && lang.match(/^[a-zA-Z0-9-_]+$/);
  const langClass = validLanguage ? `language-${lang}` : '';
  return `<pre><code class="hljs ${langClass}">${escaped ? text : escapeHtml(text)}</code></pre>`;
};

// Improve link rendering with proper security
renderer.link = function({ href, title, tokens }: { href: string; title?: string | null; tokens: any[] }) {
  // Safely handle href - ensure it's a string before processing
  let cleanHref = '#'; // Default fallback
  if (href && typeof href === 'string') {
    cleanHref = href.replace(/javascript:/gi, '');
  }

  // Extract text from tokens
  const text = tokens.map((token: any) => token.raw || token.text || '').join('');

  const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
  const target = cleanHref.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${escapeHtml(cleanHref)}"${titleAttr}${target}>${text}</a>`;
};

// Set the custom renderer
marked.setOptions({ renderer });

interface Message {
  id: number;
  text: string;
  isUser: boolean;
  timestamp: Date;
  response?: BotResponse;
  query?: string; // Store the original user question for bot messages
}

interface BotResponse {
  answer: string;
  related_content?: RelatedContent[];
  recommendations?: string[];
  file_links?: FileLink[];
  tables?: Table[];
}

interface RelatedContent {
  image?: string;
  title: string;
  url: string;
}

interface FileLink {
  title: string;
  url: string;
}

interface Table {
  title: string;
  headers: string[];
  rows: string[][];
}

interface QuestionCard {
  icon: string;
  title: string;
  description: string;
  category: string;
}

// Robust image component with fallback handling
const ImageWithFallback: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackSrc: string;
  fallbackAlt: string;
}> = ({ src, alt, className, fallbackSrc, fallbackAlt }) => {
  const [imgSrc, setImgSrc] = useState<string>(src || fallbackSrc);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setImgSrc(src || fallbackSrc);
    setHasError(false);
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (!hasError && imgSrc !== fallbackSrc) {
      setHasError(true);
      setImgSrc(fallbackSrc);
      // Only log if it's not already a fallback and not "No image found"
      if (src && src !== "No image found." && !src.includes('hutech-logo')) {
        console.warn('Image fallback applied for:', src);
      }
    }
  };

  // Don't render anything if no image available
  if (!src || src === "No image found.") {
    return (
      <img
        src={fallbackSrc}
        alt={fallbackAlt}
        className={className}
      />
    );
  }

  return (
    <img
      src={imgSrc}
      alt={hasError ? fallbackAlt : alt}
      className={className}
      onError={handleError}
    />
  );
};

function App() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      text: "Hello! I am your AI partner, Husqy. How can I help you today?",
      isUser: false,
      timestamp: new Date()
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState<'client' | 'chat'>('client');
  const [isSearching, setIsSearching] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [searchInitiated, setSearchInitiated] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [scrollTriggered, setScrollTriggered] = useState(false);
  const [activeNavItem, setActiveNavItem] = useState('Home');
  const [showChatContent, setShowChatContent] = useState(false);
  const [chatSearchEntering, setChatSearchEntering] = useState(false);
  const [searchBarPosition, setSearchBarPosition] = useState<'center' | 'bottom'>('center');

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    if (currentPage === 'chat') {
      const scrollToBottom = () => {
        window.scrollTo({
          top: document.body.scrollHeight,
          behavior: 'smooth'
        });
      };
      // Small delay to ensure DOM is updated
      setTimeout(scrollToBottom, 100);
    }
  }, [messages, currentPage]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showMenu]);

  // Add scroll detection for smooth chat page transition
  useEffect(() => {
    if (currentPage === 'client' && !isTransitioning) {
      const handleScroll = () => {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        const windowHeight = window.innerHeight;
        const documentHeight = document.documentElement.scrollHeight;

        // Check if scrolled to bottom (with small threshold)
        if (scrollTop + windowHeight >= documentHeight - 50) {
          if (!scrollTriggered) {
            setScrollTriggered(true);
            setCurrentPage('chat');
            setSearchInitiated(true);
          }
        }
      };

      window.addEventListener('scroll', handleScroll, { passive: true });

      return () => {
        window.removeEventListener('scroll', handleScroll);
      };
    }
  }, [currentPage, isTransitioning, scrollTriggered]);

  // Mock response function to simulate backend API
  const getMockResponse = (query: string): BotResponse => {
    const lowerQuery = query.toLowerCase();

    // Founder/CEO responses
    if (lowerQuery.includes('founder') || lowerQuery.includes('ceo')) {
      return {
        answer: `## Leadership at Hutech Solutions

**Founder & CEO**: John Smith has been leading Hutech Solutions since 2015, bringing over 15 years of experience in technology innovation and business strategy.

**Key Leadership Team**:
- **CTO**: Sarah Johnson - Expert in cloud architecture and AI solutions
- **VP of Engineering**: Mike Chen - Specializes in scalable software development
- **Head of Operations**: Lisa Rodriguez - Ensures seamless project delivery`,
        related_content: [
          {
            title: "About Our Leadership",
            url: "https://hutechsolutions.com/about/leadership",
            image: "https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg"
          }
        ],
        recommendations: [
          "What is our company history?",
          "Tell me about our team size",
          "What makes Hutech unique?"
        ]
      };
    }

    // Office locations
    if (lowerQuery.includes('office') || lowerQuery.includes('location')) {
      return {
        answer: `## Our Global Presence

We have offices strategically located across multiple continents to serve our clients better:

[TABLE:Office Locations]`,
        tables: [{
          title: "Office Locations",
          headers: ["Location", "Address"],
          rows: [
            ["Bengaluru (Corporate Office)", "Humantech Solutions India Pvt, Ltd, 163, 1st Floor, 9th Main Road, Bengaluru, Karnataka, India"],
            ["USA (Bentonville)", "1205, SE 33rd Street, Bentonville, AR 72712, USA"],
            ["USA (Wilmington)", "3411, Silverside Road, Tatnall Building #104, Wilmington, DE 19810, USA"],
            ["Ireland", "46 Ridgewood Manor, Melitta Road, Kildare, Ireland"],
            ["Singapore", "105 Cecil Street, The Octagon, Singapore - 069534"]
          ]
        }],
        related_content: [
          {
            title: "Contact Our Offices",
            url: "https://hutechsolutions.com/contact",
            image: "https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg"
          }
        ],
        recommendations: [
          "What are your contact details?",
          "How can I schedule a consultation?",
          "What are your operating hours?"
        ]
      };
    }

    // Services
    if (lowerQuery.includes('service') || (lowerQuery.includes('what') && lowerQuery.includes('provide'))) {
      return {
        answer: `## Our Services

We provide comprehensive technology solutions across multiple domains:

### **Software Development**
- Custom web and mobile applications
- Enterprise software solutions
- API development and integration

### **Cloud Services**
- Cloud migration and optimization
- DevOps and infrastructure management
- Scalable cloud architecture

### **AI & Machine Learning**
- Intelligent automation solutions
- Data analytics and insights
- Machine learning model development

### **Digital Transformation**
- Legacy system modernization
- Process automation
- Digital strategy consulting`,
        recommendations: [
          "What industries do you serve?",
          "Tell me about your tech stack",
          "What certifications do you have?"
        ]
      };
    }

    // Industries
    if (lowerQuery.includes('industr')) {
      return {
        answer: `## Industries We Serve

We have extensive experience across various industry verticals:

**💰 Financial Services**
- Banking and fintech solutions
- Payment processing systems
- Regulatory compliance tools

**🏥 Healthcare**
- Electronic health records
- Telemedicine platforms
- Healthcare analytics

**🛒 E-commerce & Retail**
- Online marketplaces
- Inventory management systems
- Customer experience platforms

**🏭 Manufacturing**
- Supply chain optimization
- IoT-enabled solutions
- Quality management systems

**📚 Education**
- Learning management systems
- Educational technology platforms
- Student information systems`,
        recommendations: [
          "What services do you provide?",
          "Tell me about your certifications",
          "What is your tech stack?"
        ]
      };
    }

    // Stats
    if (lowerQuery.includes('stat') || lowerQuery.includes('impressive')) {
      return {
        answer: `## Impressive Company Statistics

Here are some key metrics that showcase our growth and success:

**📈 Business Growth**
- **500+** Successful projects delivered
- **8+ years** in business
- **98%** Client satisfaction rate
- **50+** Team members globally

**🌍 Global Reach**
- **5** Office locations worldwide
- **25+** Countries served
- **100+** Happy clients

**⚡ Technical Excellence**
- **99.9%** Uptime guarantee
- **24/7** Support coverage
- **CMMI Level 3** Certified
- **ISO 27001** Compliant`,
        recommendations: [
          "What certifications do you have?",
          "Tell me about your tech stack",
          "Where are your offices located?"
        ]
      };
    }

    // Certifications
    if (lowerQuery.includes('certification') || lowerQuery.includes('certified')) {
      return {
        answer: `## Our Certifications & Compliance

We maintain the highest standards through various certifications:

**🏆 Quality Standards**
- **CMMI Level 3** - Process maturity and quality assurance
- **ISO 9001:2015** - Quality management systems
- **ISO 27001** - Information security management

**☁️ Cloud Certifications**
- **AWS Certified Solutions Architect**
- **Microsoft Azure Certified**
- **Google Cloud Professional**

**🔒 Security & Compliance**
- **SOC 2 Type II** Compliant
- **GDPR** Compliant
- **HIPAA** Ready for healthcare projects`,
        recommendations: [
          "What is your tech stack?",
          "Tell me about your services",
          "What are some impressive stats?"
        ]
      };
    }

    // Tech Stack
    if (lowerQuery.includes('tech') && lowerQuery.includes('stack')) {
      return {
        answer: `## Our Technology Stack

We use cutting-edge technologies to deliver robust solutions:

**🖥️ Frontend Technologies**
- React, Angular, Vue.js
- TypeScript, JavaScript
- Tailwind CSS, Material-UI

**⚙️ Backend Technologies**
- Node.js, Python, Java
- .NET Core, Go
- Express.js, Django, Spring Boot

**☁️ Cloud & Infrastructure**
- AWS, Azure, Google Cloud
- Docker, Kubernetes
- Terraform, Jenkins

**📊 Databases**
- PostgreSQL, MySQL
- MongoDB, Redis
- Elasticsearch

**🤖 AI/ML Technologies**
- TensorFlow, PyTorch
- OpenAI GPT, Langchain
- Scikit-learn, Pandas`,
        recommendations: [
          "What certifications do you have?",
          "What industries do you serve?",
          "Tell me about your services"
        ]
      };
    }

    // Contact
    if (lowerQuery.includes('contact') || lowerQuery.includes('reach') || lowerQuery.includes('phone') || lowerQuery.includes('email')) {
      return {
        answer: `## Contact Information

Get in touch with us through multiple channels:

**📧 Email**
- General Inquiries: [info@hutechsolutions.com](mailto:info@hutechsolutions.com)
- Sales: [sales@hutechsolutions.com](mailto:sales@hutechsolutions.com)
- Support: [support@hutechsolutions.com](mailto:support@hutechsolutions.com)

**📞 Phone Numbers**
- [ICON:phone] **India Office**: [+91 80 4040 5555](tel:+918040405555)
- [ICON:phone] **USA Office**: [+1 (479) 555-0123](tel:+14795550123)
- [ICON:mobile] **24/7 Support**: [+91 99999 88888](tel:+919999988888)

**🌐 Online**
- Website: [https://hutechsolutions.com](https://hutechsolutions.com)
- LinkedIn: [@HutechSolutions](https://linkedin.com/company/hutechsolutions)
- Twitter: [@HutechSolutions](https://twitter.com/hutechsolutions)

**📍 Corporate Address**
[ICON:location] Humantech Solutions India Pvt, Ltd
163, 1st Floor, 9th Main Road
Bengaluru, Karnataka, India`,
        file_links: [
          {
            title: "Company Brochure",
            url: "https://hutechsolutions.com/brochure.pdf"
          },
          {
            title: "Service Catalog",
            url: "https://hutechsolutions.com/services.pdf"
          }
        ],
        recommendations: [
          "What are your operating hours?",
          "How can I schedule a consultation?",
          "Where are your office locations?"
        ]
      };
    }

    // Default response for other queries
    return {
      answer: `## Thank you for your question!

I'm Husqy, your AI assistant for Hutech Solutions. I can help you learn about:

- **Company Information** - Our leadership, history, and values
- **Services** - Software development, cloud solutions, AI/ML
- **Global Presence** - Office locations and contact details
- **Technical Expertise** - Our tech stack and certifications
- **Industry Experience** - Sectors we serve and success stories

Feel free to ask me anything about Hutech Solutions! You can also click on the suggested questions below for quick answers.`,
      recommendations: [
        "Who is the founder/CEO?",
        "What services do you provide?",
        "Where are your offices?",
        "What is your tech stack?",
        "Give me your contact details"
      ]
    };
  };

  const questionCards: QuestionCard[] = [
    {
      icon: '👤',
      title: 'Founder/CEO',
      description: 'Who is the founder/who is the CEO?',
      category: 'About'
    },
    {
      icon: '🏢',
      title: 'Offices',
      description: 'Where are our offices?',
      category: 'Location'
    },
    {
      icon: '⚙️',
      title: 'Services',
      description: 'What services do we provide?',
      category: 'Services'
    },
    {
      icon: '🏭',
      title: 'Industries',
      description: 'What industries do we serve?',
      category: 'Industries'
    },
    {
      icon: '📊',
      title: 'Stats',
      description: 'What are some impressive stats about Hutech?',
      category: 'Statistics'
    },
    {
      icon: '🏆',
      title: 'Certifications',
      description: 'What certifications do we have?',
      category: 'Qualifications'
    },
    {
      icon: '💻',
      title: 'Tech Stack',
      description: 'What is our tech stack?',
      category: 'Technology'
    },
    {
      icon: '📞',
      title: 'Contact',
      description: 'Give me your contact details.',
      category: 'Contact'
    }
  ];

  const sendMessage = async (query?: string) => {
    const messageText = query || inputValue.trim();
    if (!messageText || isTransitioning) return;

    console.log('Sending message:', messageText);

    // Start the unified search bar transition animation
    setIsTransitioning(true);
    setSearchInitiated(true);
    setScrollTriggered(false);

    // Move search bar to bottom position and show chat page immediately
    setSearchBarPosition('bottom');
    setShowChatContent(true);
    setCurrentPage('chat');
    
    // Allow transition to complete then enable searching
    setTimeout(() => {
      setIsTransitioning(false);
      setIsSearching(true);
    }, 800);

    const userMessage: Message = {
      id: Date.now(),
      text: messageText,
      isUser: true,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Create a timeout promise that rejects after 3 seconds
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error('Request timeout - using mock response'));
      }, 3000);
    });

    // Create the fetch promise
    const fetchPromise = fetch('http://localhost:3001/query', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: messageText }),
    });

    try {
      // Race between fetch and timeout
      const response = await Promise.race([fetchPromise, timeoutPromise]) as Response;

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}. Response: ${errorText}`);
      }

      const data = await response.text();
      let botResponse: BotResponse;

      try {
        const jsonResponse = JSON.parse(data);
        if (jsonResponse.response) {
          botResponse = jsonResponse.response;
        } else {
          botResponse = { answer: data };
        }
      } catch (parseError) {
        botResponse = { answer: data };
      }

      const botMessage: Message = {
        id: Date.now() + 1,
        text: botResponse.answer || "Sorry, I couldn't process your request.",
        isUser: false,
        timestamp: new Date(),
        response: botResponse,
        query: messageText // Store the user's question
      };

      setMessages(prev => [...prev, botMessage]);
    } catch (error: any) {
      // Handle different types of fetch errors gracefully
      if (error.message === 'Request timeout - using mock response') {
        console.log('Request timeout - falling back to mock response');
      } else if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
        console.log('Network error detected - falling back to mock response');
      } else {
        console.log('Backend not available, using mock response:', error.message || error);
      }

      // Always use mock response as fallback when backend is unavailable
      try {
        const mockResponse = getMockResponse(messageText);
        const botMessage: Message = {
          id: Date.now() + 1,
          text: mockResponse.answer || "Sorry, I couldn't process your request.",
          isUser: false,
          timestamp: new Date(),
          response: mockResponse,
          query: messageText
        };
        setMessages(prev => [...prev, botMessage]);
      } catch (mockError) {
        console.error('Error with mock response:', mockError);
        // Ultimate fallback
        const fallbackMessage: Message = {
          id: Date.now() + 1,
          text: "I'm currently experiencing technical difficulties. Please try again later.",
          isUser: false,
          timestamp: new Date(),
          query: messageText
        };
        setMessages(prev => [...prev, fallbackMessage]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setInputValue(suggestion);
    setTimeout(() => {
      sendMessage(suggestion);
    }, 100);
  };

  const handleCardClick = (card: QuestionCard) => {
    sendMessage(card.description);
  };


  // Unified Search Bar Component
  const UnifiedSearchBar = () => (
    <div className={`unified-search-container ${searchBarPosition === 'center' ? 'search-center' : 'search-bottom'} ${isTransitioning ? 'search-moving' : ''}`}>
      <form onSubmit={handleFormSubmit} className="unified-search-form">
        <div className="search-input-wrapper">
          <input
            type="text"
            placeholder="🎤 Ask me anything..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            className="unified-search-input"
            disabled={isLoading}
          />

          {/* Three Dots Menu (only show when in bottom position) */}
          {searchBarPosition === 'bottom' && (
            <div ref={menuRef}>
              <button
                type="button"
                onClick={() => setShowMenu(!showMenu)}
                className="chat-menu-button-inside"
              >
                <div className="three-dots-vertical">
                  <div className="dot"></div>
                  <div className="dot"></div>
                  <div className="dot"></div>
                </div>
              </button>

              {showMenu && (
                <div className="chat-menu-dropdown">
                  <button
                    onClick={newChat}
                    className="menu-item"
                  >
                    <div className="menu-icon">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                      </svg>
                    </div>
                    <span>New Chat</span>
                  </button>
                  <button
                    onClick={clearChat}
                    className="menu-item"
                  >
                    <div className="menu-icon">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                      </svg>
                    </div>
                    <span>Clear Chat</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            className="search-send-button"
            disabled={!inputValue.trim() || isTransitioning}
          >
            {isLoading ? (
              <div className="searching-animation">
                <div className="dot"></div>
                <div className="dot"></div>
                <div className="dot"></div>
              </div>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0921.485 12 59.77 59.77 0 713.27 20.876L5.999 12zm0 0h7.5" />
              </svg>
            )}
          </button>
        </div>
      </form>
    </div>
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  const clearChat = () => {
    setMessages([
      {
        id: 1,
        text: "Hello! I am your AI partner, Husqy. How can I help you today?",
        isUser: false,
        timestamp: new Date()
      }
    ]);
    setShowMenu(false);
    // Keep chat content visible after clearing
  };

  const newChat = () => {
    setShowChatContent(false);
    setCurrentPage('client');
    setInputValue('');
    setShowMenu(false);
    setScrollTriggered(false);
    setSearchInitiated(false);
    setIsSearching(false);
    setIsTransitioning(false);
    setChatSearchEntering(false);
    setSearchBarPosition('center');
  };

  const handleNavClick = (navItem: string) => {
    setActiveNavItem(navItem);

    // Reset to client view for all nav items
    setShowChatContent(false);
    setCurrentPage('client');
    setSearchInitiated(false);
    setScrollTriggered(false);
    setIsTransitioning(false);
    setIsSearching(false);
    setChatSearchEntering(false);
    setSearchBarPosition('center');
  };

  if (currentPage === 'client') {
    return (
      <div className={`client-page ${showChatContent ? 'fade-out' : ''} ${isTransitioning ? 'transitioning' : ''}`}>
        {/* Header */}
        <header className="client-header">
          <div className="header-content">
            <div className="logo-section">
              <img
                src="https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg"
                alt="Hutech Solutions"
                className="hutech-logo"
              />
              <img
                src="https://hutechsolutions.com/wp-content/uploads/2024/08/cmmi-level3-logo.svg"
                alt="CMMI Level 3"
                className="cmmi-logo"
              />
            </div>
            <nav className="nav-menu">
              <button
                className={`nav-button ${activeNavItem === 'Home' ? 'active' : ''}`}
                onClick={() => handleNavClick('Home')}
              >
                Home
              </button>
              <button
                className={`nav-button ${activeNavItem === 'Features' ? 'active' : ''}`}
                onClick={() => handleNavClick('Features')}
              >
                Features
              </button>
              <button
                className={`nav-button ${activeNavItem === 'Services' ? 'active' : ''}`}
                onClick={() => handleNavClick('Services')}
              >
                Services
              </button>
              <button
                className={`nav-button ${activeNavItem === 'About' ? 'active' : ''}`}
                onClick={() => handleNavClick('About')}
              >
                About
              </button>
              <button
                className={`nav-button ${activeNavItem === 'Contact' ? 'active' : ''}`}
                onClick={() => handleNavClick('Contact')}
              >
                Contact
              </button>
              <button
                className={`nav-button ${activeNavItem === 'Chat' ? 'active' : ''}`}
                onClick={() => handleNavClick('Chat')}
              >
                💬 Chat
              </button>
            </nav>
          </div>
        </header>

        {/* Main Content */}
        <main className="client-main">
          <div className="welcome-section">
            <h1 className="welcome-title">
              <strong>Your AI Partner, <span className="ai-text husqy-gradient">Husqy</span>!</strong>
            </h1>
            <p className="welcome-subtitle">
              I'm here to help you explore Hutech Solutions' cutting-edge technology and IT services. Whether you're curious about our cutting-edge technology or need details on our IT services, feel free to ask.
            </p>
          </div>

          {/* Unified Search Bar */}
          <UnifiedSearchBar />

          {/* Question Cards - Horizontal Scroll */}
          <div className={`question-cards-container ${isTransitioning ? 'cards-disappearing' : ''}`}>
            <div className="question-cards-scroll">
              {questionCards.map((card, index) => (
                <div
                  key={index}
                  className="question-card-horizontal"
                  onClick={() => handleCardClick(card)}
                >
                  <div className="card-icon">{card.icon}</div>
                  <div className="card-content">
                    <h3 className="card-title">{card.title}</h3>
                    <p className="card-description">{card.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Chat Page
  return (
    <div className={`bg-white body ${showChatContent ? 'fade-in' : ''} ${searchInitiated && !scrollTriggered ? 'page-transition-enter-active' : ''} ${scrollTriggered ? 'page-transition-instant' : ''} ${isSearching ? 'chat-searching' : ''} ${chatSearchEntering ? 'chat-page-entering' : ''}`} id='body'>
      {/* Header - Same as client page */}
      <header className="client-header">
        <div className="header-content">
          <div className="logo-section">
            <img
              src="https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg"
              alt="Hutech Solutions"
              className="hutech-logo"
            />
            <img
              src="https://hutechsolutions.com/wp-content/uploads/2024/08/cmmi-level3-logo.svg"
              alt="CMMI Level 3"
              className="cmmi-logo"
            />
          </div>
          <nav className="nav-menu">
            <button
              className={`nav-button ${activeNavItem === 'Home' ? 'active' : ''}`}
              onClick={() => handleNavClick('Home')}
            >
              Home
            </button>
            <button
              className={`nav-button ${activeNavItem === 'Features' ? 'active' : ''}`}
              onClick={() => handleNavClick('Features')}
            >
              Features
            </button>
            <button
              className={`nav-button ${activeNavItem === 'Services' ? 'active' : ''}`}
              onClick={() => handleNavClick('Services')}
            >
              Services
            </button>
            <button
              className={`nav-button ${activeNavItem === 'About' ? 'active' : ''}`}
              onClick={() => handleNavClick('About')}
            >
              About
            </button>
            <button
              className={`nav-button ${activeNavItem === 'Contact' ? 'active' : ''}`}
              onClick={() => handleNavClick('Contact')}
            >
              Contact
            </button>
            <button
              className={`nav-button ${activeNavItem === 'Chat' ? 'active' : ''}`}
              onClick={() => handleNavClick('Chat')}
            >
              💬 Chat
            </button>
          </nav>
        </div>
      </header>

      {/* Chat History Panel */}
      <div id="chat-history" className="chat-history-container">
        {messages.map((message) => (
          <div key={message.id} className="mb-1">
            {message.isUser ? (
              <UserMessage text={message.text} />
            ) : (
              <BotMessage message={message} onSuggestionClick={handleSuggestionClick} />
            )}
          </div>
        ))}
        
        {isLoading && <LoadingMessage />}
      </div>

      {/* Unified Search Bar - renders at bottom when in chat mode */}
      <UnifiedSearchBar />
    </div>
  );
}

const UserMessage: React.FC<{ text: string }> = ({ text }) => {
  return (
    <div className="flex justify-end">
      <div className="rounded-xl rounded-br-none p-4 shadow-md chat-bubble-user prose text-sm max-w-lg">
        <div dangerouslySetInnerHTML={{ __html: marked.parse(text) as string }} />
      </div>
    </div>
  );
};

const MessageActions: React.FC<{
  message: Message;
}> = ({ message }) => {
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [isDisliked, setIsDisliked] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowExportDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const copyToClipboard = (text: string) => {
    return new Promise<void>((resolve, reject) => {
      // Try modern clipboard API first, but with proper error handling
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text)
          .then(() => resolve())
          .catch(() => {
            // If clipboard API fails, fall back to textarea method
            fallbackCopyTextToClipboard(text, resolve, reject);
          });
      } else {
        // Use fallback method directly
        fallbackCopyTextToClipboard(text, resolve, reject);
      }
    });
  };

  const fallbackCopyTextToClipboard = (text: string, resolve: () => void, reject: (err: any) => void) => {
    const textArea = document.createElement('textarea');
    textArea.value = text;

    // Make the textarea out of viewport but still accessible
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    textArea.style.width = '2em';
    textArea.style.height = '2em';
    textArea.style.padding = '0';
    textArea.style.border = 'none';
    textArea.style.outline = 'none';
    textArea.style.boxShadow = 'none';
    textArea.style.background = 'transparent';
    textArea.setAttribute('readonly', '');
    textArea.style.userSelect = 'text';

    document.body.appendChild(textArea);

    // Focus and select with better browser compatibility
    if (textArea.select) {
      textArea.focus();
      textArea.select();
    } else if (textArea.setSelectionRange) {
      textArea.focus();
      textArea.setSelectionRange(0, textArea.value.length);
    }

    try {
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);

      if (successful) {
        resolve();
      } else {
        // Final fallback: try selection API
        try {
          const selection = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(textArea);
          selection?.removeAllRanges();
          selection?.addRange(range);
          const copySuccess = document.execCommand('copy');
          selection?.removeAllRanges();

          if (copySuccess) {
            resolve();
          } else {
            reject(new Error('All copy methods failed'));
          }
        } catch (selectionError) {
          reject(new Error('Copy command and selection both failed'));
        }
      }
    } catch (err) {
      document.body.removeChild(textArea);
      reject(err);
    }
  };

  const handleCopy = () => {
    let textToCopy = '';

    // Add question (if available from message context)
    if (message.query) {
      textToCopy += `Question: ${message.query}\n\n`;
    }

    // Add answer in plain text
    const answerText = message.text?.replace(/<[^>]*>/g, '') || '';
    textToCopy += `Answer:\n${answerText}\n\n`;

    // Add related content images if available
    if (message.response?.related_content && message.response.related_content.length > 0) {
      const itemsWithImages = message.response.related_content.filter(item => item.image);
      if (itemsWithImages.length > 0) {
        textToCopy += 'Related Images:\n';
        itemsWithImages.forEach(item => {
          textToCopy += `${item.title}: ${item.image}\n`;
        });
        textToCopy += '\n';
      }
    }

    // Add file links if available
    if (message.response?.file_links && message.response.file_links.length > 0) {
      textToCopy += 'File Links:\n';
      message.response.file_links.forEach(link => {
        textToCopy += `${link.title}: ${link.url}\n`;
      });
      textToCopy += '\n';
    }

    // Add related content page URLs
    if (message.response?.related_content && message.response.related_content.length > 0) {
      textToCopy += 'Related Pages:\n';
      message.response.related_content.forEach(item => {
        textToCopy += `${item.title}: ${item.url}\n`;
      });
    }

    copyToClipboard(textToCopy)
      .then(() => {
        alert('Content copied to clipboard!');
      })
      .catch((err) => {
        console.error('Copy failed:', err);
        // Show the content in a modal or alert for manual copying
        const copyText = `Copy failed due to browser restrictions. Please manually copy this content:\n\n${textToCopy}`;
        alert(copyText);
      });
  };

  const handleShare = () => {
    const currentUrl = window.location.href;
    copyToClipboard(currentUrl)
      .then(() => {
        alert('URL copied to clipboard!');
      })
      .catch((err) => {
        console.error('Share failed:', err);
        // Show URL in a way that's easy to copy
        const shareText = `Share failed due to browser restrictions. Please manually copy this URL:\n\n${currentUrl}`;
        alert(shareText);
      });
  };

  const generatePDF = () => {
    try {
      // Create content for PDF with uploaded logo
      let content = '';

      // Add Hutech logo reference (uploaded image)
      content += 'HUTECH SOLUTIONS\n';
      content += 'Logo: https://cdn.builder.io/api/v1/image/assets%2F10441328364c47c595b473db8971cc31%2F1ba354186d5543baa8be89171a8f9823?format=webp&width=800\n';
      content += 'Connecting People and Technology\n\n';

      if (message.query) {
        content += `QUESTION: ${message.query}\n\n`;
      }

      const answerText = message.text?.replace(/<[^>]*>/g, '') || '';
      content += `ANSWER:\n${answerText}\n\n`;

      // Add tables if available
      if (message.response?.tables && message.response.tables.length > 0) {
        content += 'TABLES:\n';
        message.response.tables.forEach(table => {
          content += `\n${table.title}:\n`;
          if (table.headers && table.headers.length > 0) {
            content += table.headers.join(' | ') + '\n';
            content += table.headers.map(() => '---').join(' | ') + '\n';
          }
          table.rows.forEach(row => {
            content += row.join(' | ') + '\n';
          });
          content += '\n';
        });
        content += '\n';
      }

      // Add related content images if available
      if (message.response?.related_content && message.response.related_content.length > 0) {
        content += 'RELATED IMAGES:\n';
        message.response.related_content.forEach(item => {
          if (item.image) {
            content += `${item.title}: ${item.image}\n`;
          }
        });
        content += '\n';
      }

      // Add file links
      if (message.response?.file_links && message.response.file_links.length > 0) {
        content += 'FILE LINKS:\n';
        message.response.file_links.forEach(link => {
          content += `${link.title}: ${link.url}\n`;
        });
        content += '\n';
      }

      // Add related content URLs
      if (message.response?.related_content && message.response.related_content.length > 0) {
        content += 'PAGE URLS:\n';
        message.response.related_content.forEach(item => {
          content += `${item.title}: ${item.url}\n`;
        });
      }

      // Create a simple text-based PDF substitute
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hutech-response.txt';
      a.click();
      URL.revokeObjectURL(url);

      alert('Content downloaded as text file (PDF library not available in this environment)');
    } catch (error) {
      console.error('PDF generation failed:', error);
      alert('PDF export failed. Please try again.');
    }
  };

  const generateMarkdown = () => {
    try {
      let markdown = '';

      // Add Hutech logo (uploaded image)
      markdown += '![Hutech Solutions](https://cdn.builder.io/api/v1/image/assets%2F10441328364c47c595b473db8971cc31%2F1ba354186d5543baa8be89171a8f9823?format=webp&width=800)\n\n';
      markdown += '# Hutech Solutions\n';
      markdown += '*Connecting People and Technology*\n\n';
      markdown += '---\n\n';

      if (message.query) {
        markdown += `# ${message.query}\n\n`;
      }

      const answerText = message.text?.replace(/<[^>]*>/g, '') || '';
      markdown += `## Answer\n\n${answerText}\n\n`;

      // Add tables if available
      if (message.response?.tables && message.response.tables.length > 0) {
        markdown += '## Tables\n\n';
        message.response.tables.forEach(table => {
          markdown += `### ${table.title}\n\n`;
          if (table.headers && table.headers.length > 0) {
            markdown += '| ' + table.headers.join(' | ') + ' |\n';
            markdown += '|' + table.headers.map(() => ' --- ').join('|') + '|\n';
          }
          table.rows.forEach(row => {
            markdown += '| ' + row.join(' | ') + ' |\n';
          });
          markdown += '\n';
        });
      }

      // Add related content images
      if (message.response?.related_content && message.response.related_content.length > 0) {
        const itemsWithImages = message.response.related_content.filter(item => item.image);
        if (itemsWithImages.length > 0) {
          markdown += '## Related Images\n\n';
          itemsWithImages.forEach(item => {
            markdown += `### ${item.title}\n`;
            const imageUrl = item.image && item.image !== "No image found." ? item.image : 'https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg';
            markdown += `![${item.title}](${imageUrl})\n\n`;
          });
        }
      }

      // Add file links
      if (message.response?.file_links && message.response.file_links.length > 0) {
        markdown += '## File Links\n\n';
        message.response.file_links.forEach(link => {
          markdown += `- [📄 ${link.title}](${link.url})\n`;
        });
        markdown += '\n';
      }

      // Add related content URLs
      if (message.response?.related_content && message.response.related_content.length > 0) {
        markdown += '## Related Pages\n\n';
        message.response.related_content.forEach(item => {
          markdown += `- [🔗 ${item.title}](${item.url})\n`;
        });
      }

      const blob = new Blob([markdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hutech-response.md';
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Markdown generation failed:', error);
      alert('Markdown export failed. Please try again.');
    }
  };

  const generateDOCX = () => {
    try {
      // Create content for DOCX (using HTML format as fallback)
      let htmlContent = `
        <html>
          <head>
            <title>Hutech Solutions - Response</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }
              h1 { color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
              h2 { color: #374151; margin-top: 30px; }
              h3 { color: #6b7280; }
              .logo { text-align: center; margin-bottom: 30px; }
              .tagline { text-align: center; font-style: italic; color: #6b7280; margin-bottom: 30px; }
              .content { margin: 20px 0; }
              .links { margin-top: 20px; }
              .links a { display: block; margin: 8px 0; padding: 5px; background: #f3f4f6; text-decoration: none; border-radius: 4px; }
              .links a:hover { background: #e5e7eb; }
              .images img { max-width: 100%; height: auto; margin: 10px 0; border: 1px solid #e5e7eb; border-radius: 8px; }
              hr { border: none; border-top: 1px solid #e5e7eb; margin: 30px 0; }
            </style>
          </head>
          <body>
            <div class="logo">
              <img src="https://cdn.builder.io/api/v1/image/assets%2F10441328364c47c595b473db8971cc31%2F1ba354186d5543baa8be89171a8f9823?format=webp&width=800" alt="Hutech Solutions" style="height: 80px;">
            </div>
            <div class="tagline">
              <strong>Connecting People and Technology</strong>
            </div>
            <hr>
      `;

      if (message.query) {
        htmlContent += `<h1>${message.query}</h1>`;
      }

      const answerText = message.text?.replace(/<[^>]*>/g, '') || '';
      htmlContent += `<div class="content"><h2>Answer</h2><p>${answerText}</p></div>`;

      // Add tables if available
      if (message.response?.tables && message.response.tables.length > 0) {
        htmlContent += '<div class="tables"><h2>Tables</h2>';
        message.response.tables.forEach(table => {
          htmlContent += `<h3>${table.title}</h3>`;
          htmlContent += '<table style="width: 100%; border-collapse: collapse; margin: 10px 0; border: 1px solid #e5e7eb;">';
          if (table.headers && table.headers.length > 0) {
            htmlContent += '<thead style="background-color: #f3f4f6;"><tr>';
            table.headers.forEach(header => {
              htmlContent += `<th style="padding: 8px; border: 1px solid #e5e7eb; text-align: left;">${header}</th>`;
            });
            htmlContent += '</tr></thead>';
          }
          htmlContent += '<tbody>';
          table.rows.forEach(row => {
            htmlContent += '<tr>';
            row.forEach(cell => {
              htmlContent += `<td style="padding: 8px; border: 1px solid #e5e7eb;">${cell}</td>`;
            });
            htmlContent += '</tr>';
          });
          htmlContent += '</tbody></table>';
        });
        htmlContent += '</div>';
      }

      // Add related content images
      if (message.response?.related_content && message.response.related_content.length > 0) {
        const itemsWithImages = message.response.related_content.filter(item => item.image);
        if (itemsWithImages.length > 0) {
          htmlContent += '<div class="images"><h2>Related Images</h2>';
          itemsWithImages.forEach(item => {
            const imageUrl = item.image && item.image !== "No image found." ? item.image : 'https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg';
            htmlContent += `<h3>${item.title}</h3><img src="${imageUrl}" alt="${item.title}">`;
          });
          htmlContent += '</div>';
        }
      }

      // Add file links
      if (message.response?.file_links && message.response.file_links.length > 0) {
        htmlContent += '<div class="links"><h2>File Links</h2>';
        message.response.file_links.forEach(link => {
          htmlContent += `<a href="${link.url}" target="_blank">📄 ${link.title}</a>`;
        });
        htmlContent += '</div>';
      }

      // Add related content URLs
      if (message.response?.related_content && message.response.related_content.length > 0) {
        htmlContent += '<div class="links"><h2>Related Pages</h2>';
        message.response.related_content.forEach(item => {
          htmlContent += `<a href="${item.url}" target="_blank">🔗 ${item.title}</a>`;
        });
        htmlContent += '</div>';
      }

      htmlContent += `
            <hr>
            <div style="text-align: center; color: #6b7280; font-size: 12px; margin-top: 30px;">
              <p>Generated by Hutech Solutions AI Assistant</p>
              <p>For more information, visit <a href="https://hutechsolutions.com">hutechsolutions.com</a></p>
            </div>
          </body>
        </html>
      `;

      const blob = new Blob([htmlContent], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hutech-response.html';
      a.click();
      URL.revokeObjectURL(url);

      alert('Content downloaded as HTML file (DOCX library not available in this environment)');
    } catch (error) {
      console.error('DOCX generation failed:', error);
      alert('DOCX export failed. Please try again.');
    }
  };

  return (
    <div className="flex items-center gap-2 mt-2 mb-4 px-4">
      {/* Like/Dislike Buttons */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => setIsLiked(!isLiked)}
          className={`p-1.5 rounded-lg transition-all ${
            isLiked ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
          title="Like this response"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill={isLiked ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.633 10.5c.806 0 1.533-.446 2.031-1.08a9.041 9.041 0 012.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 00.322-1.672V3a.75.75 0 01.75-.75A2.25 2.25 0 0116.5 4.5c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 01-2.649 7.521c-.388.482-.987.729-1.605.729H13.48c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 00-1.423-.23H5.904M14.25 9h2.25M5.904 18.75c.083.205.173.405.27.602.197.4-.078.898-.523.898h-.908c-.889 0-1.713-.518-1.972-1.368a12 12 0 01-.521-3.507c0-1.553.295-3.036.831-4.398C3.387 10.203 4.167 9.75 5.25 9.75h1.053c.472 0 .745.556.5.96a8.958 8.958 0 00-1.302 4.665c0 1.194.232 2.333.654 3.375z" />
          </svg>
        </button>

        <button
          onClick={() => setIsDisliked(!isDisliked)}
          className={`p-1.5 rounded-lg transition-all ${
            isDisliked ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
          title="Dislike this response"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill={isDisliked ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 15h2.25m8.024-9.75c.011.05.028.1.052.148.591 1.2.924 2.55.924 3.977a8.96 8.96 0 01-.999 4.125m.023-8.25c-.076-.365.183-.75.575-.75h.908c.889 0 1.713.518 1.972 1.368.339 1.11.521 2.287.521 3.507 0 1.553-.295 3.036-.831 4.398C20.613 14.797 19.833 15.25 18.75 15.25h-1.053c-.472 0-.745-.556-.5-.96a8.95 8.95 0 00.303-.54m.023-8.25H16.48a4.5 4.5 0 01-1.423-.23l-3.114-1.04a4.5 4.5 0 00-1.423-.23H5.904m10.598 9.75H13.5c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 00-1.423-.23H5.904m10.598 9.75c.018.386.063.744.134 1.083.142.678-.069 1.414-.695 1.732-.502.26-1.11.384-1.728.384H9.458A2.25 2.25 0 017.5 18.25v-.832c0-.64.263-1.171.671-1.729.806-1.096 1.653-2.317 2.329-3.732z" />
          </svg>
        </button>
      </div>

      {/* Copy Button */}
      <button
        onClick={handleCopy}
        className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
        title="Copy response to clipboard"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-4 h-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
        </svg>
      </button>

      {/* Share Button */}
      <button
        onClick={handleShare}
        className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
        title="Share this conversation"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-4 h-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
        </svg>
      </button>

      {/* Export Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setShowExportDropdown(!showExportDropdown)}
          className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
          title="Export options"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
        </button>

        {showExportDropdown && (
          <div className="absolute bottom-full left-0 mb-2 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[120px] z-50">
            <button
              onClick={generatePDF}
              className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
            >
              📄 PDF
            </button>
            <button
              onClick={generateMarkdown}
              className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
            >
              📝 Markdown
            </button>
            <button
              onClick={generateDOCX}
              className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
            >
              📄 Word
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const BotMessage: React.FC<{
  message: Message;
  onSuggestionClick: (suggestion: string) => void;
}> = ({ message, onSuggestionClick }) => {
  return (
    <div className="flex justify-start">
      <div className="flex flex-col w-full max-w-4xl">
        <div className="rounded-xl rounded-bl-none p-4 shadow-md bg-white border border-gray-200 prose text-sm">
          <div className="chat-message-content" dangerouslySetInnerHTML={{ __html: marked.parse(message.text) as string }} />
          
          {/* Handle structured data from response */}
          {message.response && (
            <>
              {/* Display tables if present */}
              {message.response.tables && message.response.tables.length > 0 && (
                <div className="tables-section mt-4">
                  {message.response.tables.map((table, tableIndex) => (
                    <div key={tableIndex} className="overflow-x-auto mb-4">
                      <table className="w-full border-collapse border border-gray-300 rounded-lg overflow-hidden">
                        <thead>
                          <tr className="bg-gray-50">
                            {table.headers.map((header, headerIndex) => (
                              <th key={headerIndex} className="px-4 py-2 text-left border border-gray-300 font-semibold text-gray-700">
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row, rowIndex) => (
                            <tr key={rowIndex} className={rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                              {row.map((cell, cellIndex) => (
                                <td key={cellIndex} className="px-4 py-2 border border-gray-300 text-gray-600">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {/* Display related content if present */}
              {message.response.related_content && message.response.related_content.length > 0 && (
                <div className="related-content mt-4">
                  <div className="card-carousel-container">
                    {message.response.related_content.map((item, index) => (
                      <div key={index} className="card-carousel-item bg-white border border-gray-200 rounded-lg p-3 shadow-sm">
                        <ImageWithFallback
                          src={item.image}
                          alt={item.title}
                          className="w-full h-24 object-cover rounded-md mb-2"
                          fallbackSrc="https://hutechsolutions.com/wp-content/uploads/2024/08/hutech-logo-1.svg"
                          fallbackAlt="Hutech Solutions"
                        />
                        <h3 className="font-medium text-sm text-gray-800 line-clamp-2 mb-1">{item.title}</h3>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-600 hover:text-blue-800 transition-colors inline-flex items-center gap-1"
                        >
                          Visit page
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Display file links if present */}
              {message.response.file_links && message.response.file_links.length > 0 && (
                <div className="file-links mt-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">📎 Related Files</h4>
                  <div className="space-y-2">
                    {message.response.file_links.map((link, index) => (
                      <a
                        key={index}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        {link.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Display recommendations if present */}
              {message.response.recommendations && message.response.recommendations.length > 0 && (
                <div className="recommendations mt-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">💡 Related Questions</h4>
                  <div className="grid grid-cols-1 gap-2">
                    {message.response.recommendations.map((suggestion, index) => (
                      <button
                        key={index}
                        onClick={() => onSuggestionClick(suggestion)}
                        className="suggestion-button text-left px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors inline-flex items-center gap-2"
                      >
                        <svg className="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        
        {/* Message Actions */}
        <MessageActions message={message} />
      </div>
    </div>
  );
};

const LoadingMessage: React.FC = () => {
  return (
    <div className="flex justify-start">
      <div className="rounded-xl rounded-bl-none p-4 shadow-md bg-white border border-gray-200 max-w-lg">
        <div className="flex items-center space-x-2">
          <div className="flex space-x-1">
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse"></div>
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }}></div>
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }}></div>
          </div>
          <span className="text-sm text-gray-500">Husqy is thinking...</span>
        </div>
      </div>
    </div>
  );
};

export default App;
