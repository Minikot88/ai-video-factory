export const styles = ['2d-cartoon','2.5d-documentary','3d-cartoon','motion-graphics','infographic','whiteboard','cinematic-documentary','product-photo'];
export const usesThree = style => ['2.5d-documentary','3d-cartoon','cinematic-documentary','low-poly'].includes(style);

export function selectStyle(topic, scenes = []) {
  const brief=String(topic).normalize('NFKC').toLowerCase();
  const rules=[
    [/ไวต์บอร์ด|กระดานขาว|whiteboard/,'whiteboard'],
    [/2[.,]5\s*d|2[.,]5\s*มิติ|parallax/,'2.5d-documentary'],
    [/3\s*d|สามมิติ|3\s*มิติ/,'3d-cartoon'],
    [/2\s*d|สองมิติ|2\s*มิติ/,'2d-cartoon'],
    [/อินโฟกราฟิก|infographic|สถิติ|statistics|เปรียบเทียบ/,'infographic'],
    [/โมชั่นกราฟิก|motion graphics|kinetic|โลโก้|logo/,'motion-graphics'],
    [/cinematic|ภาพยนตร์|สารคดีเชิงภาพยนตร์/,'cinematic-documentary'],
    [/สารคดี|ประวัติศาสตร์|documentary|historical/,'2.5d-documentary'],
    [/การ์ตูน|นิทาน|cartoon|fairy tale/,'2d-cartoon']
  ];
  return rules.find(([pattern])=>pattern.test(brief))?.[1] ??
    (scenes.some(scene=>scene.visual==='infographic')?'infographic':'2d-cartoon');
}
