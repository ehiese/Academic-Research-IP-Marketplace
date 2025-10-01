;; Academic Research IP Marketplace Smart Contract
;; A decentralized marketplace for buying, selling, and licensing academic research intellectual property

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-unauthorized (err u102))
(define-constant err-already-exists (err u103))
(define-constant err-invalid-price (err u104))
(define-constant err-insufficient-funds (err u105))
(define-constant err-already-sold (err u106))
(define-constant err-not-for-sale (err u107))
(define-constant err-invalid-status (err u108))
(define-constant err-self-purchase (err u109))
(define-constant err-expired (err u110))
(define-constant err-invalid-royalty (err u111))

;; Data Variables
(define-data-var platform-fee-percentage uint u250) ;; 2.5% (basis points)
(define-data-var research-counter uint u0)
(define-data-var license-counter uint u0)

;; Data Maps
(define-map research-ips
  { research-id: uint }
  {
    owner: principal,
    title: (string-ascii 256),
    description: (string-ascii 1024),
    ipfs-hash: (string-ascii 64),
    price: uint,
    category: (string-ascii 64),
    for-sale: bool,
    royalty-percentage: uint, ;; basis points (e.g., 500 = 5%)
    total-sales: uint,
    created-at: uint,
    updated-at: uint
  }
)

(define-map research-licenses
  { license-id: uint }
  {
    research-id: uint,
    licensee: principal,
    license-type: (string-ascii 32), ;; "exclusive", "non-exclusive", "commercial", "academic"
    duration: uint, ;; in seconds
    price: uint,
    granted-at: uint,
    expires-at: uint,
    active: bool
  }
)

(define-map user-research
  { user: principal, research-id: uint }
  { purchased: bool }
)

(define-map research-reviews
  { research-id: uint, reviewer: principal }
  {
    rating: uint, ;; 1-5 stars
    comment: (string-ascii 512),
    timestamp: uint
  }
)

(define-map research-citations
  { research-id: uint }
  { citation-count: uint }
)

;; Read-only functions
(define-read-only (get-research-ip (research-id uint))
  (map-get? research-ips { research-id: research-id })
)

(define-read-only (get-license (license-id uint))
  (map-get? research-licenses { license-id: license-id })
)

(define-read-only (get-platform-fee)
  (var-get platform-fee-percentage)
)

(define-read-only (get-research-counter)
  (var-get research-counter)
)

(define-read-only (has-purchased (user principal) (research-id uint))
  (default-to false 
    (get purchased (map-get? user-research { user: user, research-id: research-id }))
  )
)

(define-read-only (get-review (research-id uint) (reviewer principal))
  (map-get? research-reviews { research-id: research-id, reviewer: reviewer })
)

(define-read-only (get-citation-count (research-id uint))
  (default-to u0
    (get citation-count (map-get? research-citations { research-id: research-id }))
  )
)

(define-read-only (calculate-fee (amount uint))
  (/ (* amount (var-get platform-fee-percentage)) u10000)
)

(define-read-only (calculate-royalty (amount uint) (royalty-percentage uint))
  (/ (* amount royalty-percentage) u10000)
)

;; Private functions
(define-private (is-research-owner (research-id uint) (user principal))
  (match (map-get? research-ips { research-id: research-id })
    research (is-eq (get owner research) user)
    false
  )
)

;; Public functions

;; Register new research IP
(define-public (register-research-ip 
  (title (string-ascii 256))
  (description (string-ascii 1024))
  (ipfs-hash (string-ascii 64))
  (price uint)
  (category (string-ascii 64))
  (royalty-percentage uint)
)
  (let
    (
      (new-id (+ (var-get research-counter) u1))
      (timestamp (unwrap! (get-timestamp) err-invalid-status))
    )
    (asserts! (> price u0) err-invalid-price)
    (asserts! (<= royalty-percentage u5000) err-invalid-royalty) ;; Max 50% royalty
    
    (map-set research-ips
      { research-id: new-id }
      {
        owner: tx-sender,
        title: title,
        description: description,
        ipfs-hash: ipfs-hash,
        price: price,
        category: category,
        for-sale: true,
        royalty-percentage: royalty-percentage,
        total-sales: u0,
        created-at: timestamp,
        updated-at: timestamp
      }
    )
    (var-set research-counter new-id)
    (ok new-id)
  )
)

;; Purchase research IP
(define-public (purchase-research (research-id uint))
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
      (price (get price research))
      (owner (get owner research))
      (royalty-pct (get royalty-percentage research))
      (platform-fee (calculate-fee price))
      (royalty-fee (calculate-royalty price royalty-pct))
      (owner-payment (- (- price platform-fee) royalty-fee))
    )
    (asserts! (get for-sale research) err-not-for-sale)
    (asserts! (not (is-eq tx-sender owner)) err-self-purchase)
    (asserts! (not (has-purchased tx-sender research-id)) err-already-exists)
    
    ;; Transfer payment
    (try! (stx-transfer? owner-payment tx-sender owner))
    (try! (stx-transfer? platform-fee tx-sender contract-owner))
    
    ;; Record purchase
    (map-set user-research
      { user: tx-sender, research-id: research-id }
      { purchased: true }
    )
    
    ;; Update research stats
    (map-set research-ips
      { research-id: research-id }
      (merge research { 
        total-sales: (+ (get total-sales research) u1),
        updated-at: (unwrap! (get-timestamp) err-invalid-status)
      })
    )
    
    (ok true)
  )
)

;; Create license for research
(define-public (create-license
  (research-id uint)
  (licensee principal)
  (license-type (string-ascii 32))
  (duration uint)
  (price uint)
)
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
      (new-license-id (+ (var-get license-counter) u1))
      (timestamp (unwrap! (get-timestamp) err-invalid-status))
      (expiry (+ timestamp duration))
    )
    (asserts! (is-research-owner research-id tx-sender) err-unauthorized)
    (asserts! (> price u0) err-invalid-price)
    
    (map-set research-licenses
      { license-id: new-license-id }
      {
        research-id: research-id,
        licensee: licensee,
        license-type: license-type,
        duration: duration,
        price: price,
        granted-at: timestamp,
        expires-at: expiry,
        active: true
      }
    )
    
    (var-set license-counter new-license-id)
    (ok new-license-id)
  )
)

;; Accept and pay for license
(define-public (accept-license (license-id uint))
  (let
    (
      (license (unwrap! (map-get? research-licenses { license-id: license-id }) err-not-found))
      (research (unwrap! (map-get? research-ips { research-id: (get research-id license) }) err-not-found))
      (price (get price license))
      (platform-fee (calculate-fee price))
      (owner-payment (- price platform-fee))
    )
    (asserts! (is-eq tx-sender (get licensee license)) err-unauthorized)
    (asserts! (get active license) err-invalid-status)
    
    ;; Transfer payment
    (try! (stx-transfer? owner-payment tx-sender (get owner research)))
    (try! (stx-transfer? platform-fee tx-sender contract-owner))
    
    (ok true)
  )
)

;; Update research price
(define-public (update-research-price (research-id uint) (new-price uint))
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
    )
    (asserts! (is-research-owner research-id tx-sender) err-unauthorized)
    (asserts! (> new-price u0) err-invalid-price)
    
    (map-set research-ips
      { research-id: research-id }
      (merge research { 
        price: new-price,
        updated-at: (unwrap! (get-timestamp) err-invalid-status)
      })
    )
    (ok true)
  )
)

;; Toggle research for sale status
(define-public (toggle-for-sale (research-id uint))
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
    )
    (asserts! (is-research-owner research-id tx-sender) err-unauthorized)
    
    (map-set research-ips
      { research-id: research-id }
      (merge research { 
        for-sale: (not (get for-sale research)),
        updated-at: (unwrap! (get-timestamp) err-invalid-status)
      })
    )
    (ok true)
  )
)

;; Add review for research
(define-public (add-review
  (research-id uint)
  (rating uint)
  (comment (string-ascii 512))
)
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
    )
    (asserts! (has-purchased tx-sender research-id) err-unauthorized)
    (asserts! (and (>= rating u1) (<= rating u5)) err-invalid-status)
    
    (map-set research-reviews
      { research-id: research-id, reviewer: tx-sender }
      {
        rating: rating,
        comment: comment,
        timestamp: (unwrap! (get-timestamp) err-invalid-status)
      }
    )
    (ok true)
  )
)

;; Add citation
(define-public (add-citation (research-id uint))
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
      (current-citations (get-citation-count research-id))
    )
    (map-set research-citations
      { research-id: research-id }
      { citation-count: (+ current-citations u1) }
    )
    (ok true)
  )
)

;; Transfer research ownership
(define-public (transfer-research (research-id uint) (new-owner principal))
  (let
    (
      (research (unwrap! (map-get? research-ips { research-id: research-id }) err-not-found))
    )
    (asserts! (is-research-owner research-id tx-sender) err-unauthorized)
    
    (map-set research-ips
      { research-id: research-id }
      (merge research { 
        owner: new-owner,
        updated-at: (unwrap! (get-timestamp) err-invalid-status)
      })
    )
    (ok true)
  )
)

;; Revoke license
(define-public (revoke-license (license-id uint))
  (let
    (
      (license (unwrap! (map-get? research-licenses { license-id: license-id }) err-not-found))
      (research (unwrap! (map-get? research-ips { research-id: (get research-id license) }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get owner research)) err-unauthorized)
    
    (map-set research-licenses
      { license-id: license-id }
      (merge license { active: false })
    )
    (ok true)
  )
)

;; Admin: Update platform fee
(define-public (update-platform-fee (new-fee uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (<= new-fee u1000) err-invalid-price) ;; Max 10%
    (var-set platform-fee-percentage new-fee)
    (ok true)
  )
)

;; Helper function to get timestamp (simulated)
;; In production, you would use block-height or integrate with an oracle
(define-private (get-timestamp)
  (ok stacks-block-height)
)