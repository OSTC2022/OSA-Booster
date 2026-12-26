import { ShopCartProvider } from "@/components/shop-cart";

/** /shop 하위(스토어·상품 상세·주문서·주문 조회) 공통 — localStorage 장바구니 + 드로어 */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <ShopCartProvider>{children}</ShopCartProvider>;
}
